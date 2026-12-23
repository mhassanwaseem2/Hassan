require('dotenv').config();
const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');

const app = express();
const db = new Database(process.env.DB_FILE || 'vybora.sqlite');
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET;
const ADMIN_USER = process.env.ADMIN_USER || 'admin';
const ADMIN_PASSWORD_HASH = process.env.ADMIN_PASSWORD_HASH;
const WHATSAPP_NUMBER = (process.env.WHATSAPP_NUMBER || '').replace(/\D/g, '');

if (!JWT_SECRET || !ADMIN_PASSWORD_HASH) {
  console.error('Missing JWT_SECRET or ADMIN_PASSWORD_HASH. Copy .env.example to .env and configure it.');
  process.exit(1);
}

db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 order_number TEXT NOT NULL UNIQUE,
 customer_name TEXT NOT NULL,
 phone TEXT NOT NULL,
 email TEXT,
 address TEXT NOT NULL,
 city TEXT NOT NULL,
 postal_code TEXT,
 notes TEXT,
 payment_method TEXT NOT NULL,
 items_json TEXT NOT NULL,
 total INTEGER NOT NULL,
 status TEXT NOT NULL DEFAULT 'Pending',
 created_at TEXT NOT NULL
);
`);
app.use(express.json({limit:'100kb'}));
app.use(express.static(path.join(__dirname,'public')));

function auth(req,res,next){
  const raw=(req.headers.authorization||'').replace(/^Bearer\s+/i,'');
  try { const payload=jwt.verify(raw,JWT_SECRET); req.admin=payload; next(); }
  catch { res.status(401).json({error:'Invalid or expired admin session. Please sign in again.'}); }
}
const clean=(v,max=500)=>String(v??'').trim().slice(0,max);
app.post('/api/orders',(req,res)=>{
  const b=req.body||{};
  const customerName=clean(b.customerName,100), phone=clean(b.phone,30), email=clean(b.email,150);
  const address=clean(b.address,300), city=clean(b.city,100), postalCode=clean(b.postalCode,30), notes=clean(b.notes,1000);
  const paymentMethod=clean(b.paymentMethod,40);
  if(!customerName||!phone||!address||!city) return res.status(400).json({error:'Please complete all required customer and delivery fields.'});
  if(!['Cash on Delivery','Bank transfer'].includes(paymentMethod)) return res.status(400).json({error:'Please select a valid payment method.'});
  if(!Array.isArray(b.items)||!b.items.length||b.items.length>50) return res.status(400).json({error:'Your cart is empty or invalid.'});
  const items=[];
  for(const item of b.items){
    const name=clean(item.name,120), quantity=Number(item.quantity), unitPrice=Number(item.unitPrice);
    if(!name||!Number.isInteger(quantity)||quantity<1||quantity>99||!Number.isInteger(unitPrice)||unitPrice<0) return res.status(400).json({error:'An item in your cart is invalid.'});
    items.push({name,quantity,unitPrice,category:clean(item.category,60)});
  }
  const total=items.reduce((sum,item)=>sum+item.quantity*item.unitPrice,0);
  const orderNumber='VYB-'+Date.now().toString().slice(-8);
  const createdAt=new Date().toISOString();
  const result=db.prepare(`INSERT INTO orders(order_number,customer_name,phone,email,address,city,postal_code,notes,payment_method,items_json,total,status,created_at)
  VALUES(@order_number,@customer_name,@phone,@email,@address,@city,@postal_code,@notes,@payment_method,@items_json,@total,'Pending',@created_at)`).run({
    order_number:orderNumber,customer_name:customerName,phone,email,address,city,postal_code:postalCode,notes,
    payment_method:paymentMethod,items_json:JSON.stringify(items),total,created_at:createdAt
  });
  const waText=[
    `New VYBORA order: ${orderNumber}`,`Customer: ${customerName}`,`Phone: ${phone}`,
    `Address: ${address}, ${city} ${postalCode}`,`Payment: ${paymentMethod}`,
    'Items:',...items.map(i=>`${i.name} x ${i.quantity} — Rs. ${i.unitPrice*i.quantity}`),`Total: Rs. ${total}`,
    notes?`Notes: ${notes}`:''
  ].filter(Boolean).join('\n');
  const whatsappUrl=WHATSAPP_NUMBER?`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(waText)}`:null;
  res.status(201).json({success:true,id:result.lastInsertRowid,orderNumber,whatsappUrl});
});
app.post('/api/admin/login',(req,res)=>{
  const username=clean(req.body?.username,80), password=String(req.body?.password||'');
  if(username!==ADMIN_USER||!bcrypt.compareSync(password,ADMIN_PASSWORD_HASH)) return res.status(401).json({error:'Incorrect username or password.'});
  const token=jwt.sign({username},JWT_SECRET,{expiresIn:'12h'});
  res.json({token});
});
app.get('/api/admin/orders',auth,(req,res)=>{
  const rows=db.prepare('SELECT * FROM orders ORDER BY id DESC').all().map(row=>({
    id:row.id,orderNumber:row.order_number,customerName:row.customer_name,phone:row.phone,email:row.email,
    address:row.address,city:row.city,postalCode:row.postal_code,notes:row.notes,paymentMethod:row.payment_method,
    items:JSON.parse(row.items_json),total:row.total,status:row.status,createdAt:row.created_at
  }));
  res.json({orders:rows});
});
app.patch('/api/admin/orders/:id/status',auth,(req,res)=>{
  const allowed=['Pending','Confirmed','Shipped','Delivered','Cancelled'];
  const status=clean(req.body?.status,30);
  if(!allowed.includes(status)) return res.status(400).json({error:'Invalid order status.'});
  const result=db.prepare('UPDATE orders SET status=? WHERE id=?').run(status,Number(req.params.id));
  if(!result.changes) return res.status(404).json({error:'Order not found.'});
  res.json({success:true});
});
app.get('/api/health',(req,res)=>res.json({ok:true,service:'VYBORA order system'}));
app.listen(PORT,()=>console.log(`VYBORA running at http://localhost:${PORT}`));
