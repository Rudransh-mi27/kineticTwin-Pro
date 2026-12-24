import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import  connectDB  from './config/db.js';
import sessionsRoutes from './routes/sessionRoutes.js';
import { errorHandler } from './middleware/errorHandler.js';    

const app=express();
const port=process.env.PORT || 5000;
app.use(cors({
    origin: process.env.CLIENT_URL ? process.env.CLIENT_URL.split(','):'*',
}))
app.use(express.json());

app.get('/api/health',(req,res)=>{
    res.json({status:'ok'})
}
)
app.use('/api/sessions',sessionsRoutes);

app.use(errorHandler);

connectDB().then(() =>{
app.listen(port,()=>{
    console.log(`server is running on ${port}`);
});
});