import app from './app.js';

const port=Number(process.env.PORT||3000);
if(!Number.isInteger(port)||port<1||port>65535)throw new Error('PORT must be a valid port number.');
const server=app.listen(port,'0.0.0.0',()=>console.log('Dhanaakshi Corporation server is ready.'));
for(const signal of ['SIGTERM','SIGINT']){
  process.on(signal,()=>server.close(()=>process.exit(0)));
}
