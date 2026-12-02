const express = require('express');
const app = express();

app.get('/', (req, res) => res.send('QRKalkan Canli!'));
app.get('/ping', (req, res) => res.send('OK'));

app.get('/webhook/meta', (req, res) => {
    if (req.query['hub.verify_token'] === (process.env.VERIFY_TOKEN || 'qrkalkan_2026_gizli')) {
        return res.send(req.query['hub.challenge']);
    }
    res.sendStatus(403);
});

app.post('/webhook/meta', (req, res) => res.sendStatus(200));

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => console.log('Basladi'));
