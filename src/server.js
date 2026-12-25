import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import  connectDB  from './config/db.js';
import sessionsRoutes from './routes/sessionRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';    

const app=express();
const port=process.env.PORT || 5000;


const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((url) => url.trim())
  : '*';

app.use(
  cors({
    origin: '*',
    allowedHeaders: ['Content-Type', 'Authorization', 'ngrok-skip-browser-warning'],
  })
);

app.use(express.json());

app.get('/api/health',(req,res)=>{
    res.json({status:'ok'})
}
)
app.use('/api/sessions',sessionsRoutes);
app.use('/api/chat', chatRoutes);
app.use(errorHandler);

connectDB().then(() =>{
app.listen(port,()=>{
    console.log(`server is running on ${port}`);
});
});