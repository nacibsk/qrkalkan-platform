const express = require('express');
const QRCode = require('qrcode');
const axios = require('axios');
const cron = require('node-cron');
const fs = require('fs');
const app = express();

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const ADMIN_PHONE = process.env.ADMIN_PHONE || '905XXXXXXXXX';
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN || 'META_TOKEN_BURAYA';
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID || 'META_PHONE_ID_BURAYA';
const VERIFY_TOKEN = process.env.VERIFY_TOKEN || 'qrkalkan_2026_gizli';
const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

const DB_FILE = './data.json';
let db = { tenants: {}, users: [], pendingAds: {}, surveys: {}, requests: {} };

if (fs.existsSync(DB_FILE)) {
    db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    if (!db.surveys) db.surveys = {};
    if (!db.requests) db.requests = {};
}
function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

const SECTOR_CONFIG = {
    FABRIKA: { title: 'Fabrika Uretim, ISG ve Patron Kalkani', color: '#334155', actions: ['Makine Basi ISG Baret Onayi', 'Hammadde Kantar ve Irsaliye Fotografi', 'Gece Vardiyasi Saatlik Hat Kontrolu'] },
    OTEL: { title: 'Otel Kalite, Hijyen ve 4 Dilde Oda QR Sistemi', color: '#6d28d9', actions: ['Mutfak Soguk Oda ve Havuz Klor Kaniti', '4 Dilde Oda Istek ve Kotu Yorum Onleyici', 'Oda Temizlik Tamamlandi'] },
    MUTEAHHIT: { title: 'Santiye ve 4 Dilde Satis Ofisi Kontrol Paneli', color: '#b45309', actions: ['Demir ve Beton Irsaliye Fotografi', 'Gunluk ISG Baret ve SGK Giris Onayi', '4 Dilde Daire Katalogu'] },
    HAVALIMANI: { title: 'Terminal Vardiya, Apron ve Yolcu QR Sistemi', color: '#0284c7', actions: ['7/24 Banko Acilis Fotografi', 'Vardiya Servisi Hatirlatici', '4 Dilde Yolcu Degerlendirme'] },
    HAL: { title: 'Hal Komisyoncu ve Soguk Depo Yonetimi', color: '#15803d', actions: ['Sabah 05:00 Acilis ve Kantar Fisi', 'Plastik Bos Kasa Zimmet Kaydi', 'Soguk Depo Derece ve HKS Kunye'] },
    OTOGAR: { title: 'Otogar Yazihane ve Sefer Kontrolu', color: '#0369a1', actions: ['U-ETDS Kalkis ve Gise Acilis Kaniti', 'Emanet Kargo Teslim Fotografi', 'Son Dakika Bos Koltuk Ilani'] },
    SERVIS: { title: 'Okul ve Personel Servisi Guvenlik Asistani', color: '#b91c1c', actions: ['Veliye Servis Kapida Bildirimi', 'Sefer Sonu Bos Arka Koltuk Fotografi', 'Guzergah ve Muayene Takibi'] },
    TAXI: { title: 'Akilli Taksi ve 4 Dilde Turist Rehberi', color: '#ca8a04', actions: ['4 Dilde Turist Tarife ve VIP Tur', 'Vardiya Devir 4 Kose Kaporta ve Z Raporu', 'Durak Uzun Yol Cagri Agi'] },
    GALERI: { title: '7/24 Akilli Arac Vitrini ve Test Surusu', color: '#1d4ed8', actions: ['Arac Ekspertiz ve 4 Dilde Tanitim', 'Test Surusu Ehliyet ve Ceza Kilidi', 'Esnaf Kapali Takas Havuzu'] },
    RENTACAR: { title: 'Rent a Car Hasar ve KABIS Kalkani', color: '#0f766e', actions: ['6 Aci Kaporta ve Lastik Kilidi', '4 Dilde Yakit ve Kaza Uyarisi', 'KABIS Bildirim ve Sure Uzatma'] },
    SIGORTA: { title: 'Dijital Acente ve Hasar Kalkani', color: '#047857', actions: ['Kaza Ani 6 Adimli Gorsel Tutanak', 'Acente Logolu Arac Cami QR Karti', 'Police Yenileme ve Deger Kaybi'] },
    KUAFOR: { title: 'Salon ve Musteri Sadakat Ekrani', color: '#be185d', actions: ['Musteri Sac Boya Formulu Kaydet', 'Sadakat Puani ve Google 5 Yildiz', 'Sabit Fiyat ve Bakim Menusu'] },
    EMLAK: { title: 'Emlak Portfoy ve Yer Gosterme Kalkani', color: '#4f46e5', actions: ['Dijital Yer Gosterme Belgesi Onayi', 'Emlakcilar Arasi Komisyon Korumali Paslasma', '4 Dilde Gayrimenkul Tanitim Karti'] },
    SAGLIK: { title: 'Klinik ve Hasta Takip Asistani', color: '#0891b2', actions: ['Randevu ve Tedavi Sonrasi Kontrol', 'Ilac ve Bakim Hatirlatici', 'Hasta Memnuniyet ve Google Yorum'] },
    HUKUK: { title: 'Avukat ve Hukuk Burosu Asistani', color: '#1e293b', actions: ['Muvekkil Dosya ve Durusma Bilgilendirme', 'Hazir Ihtarname ve Dilekce Sablonu', 'Vekalet ve Evrak Takip'] },
    KRES: { title: 'Kres ve Anaokulu Veli Guvenlik Sistemi', color: '#db2777', actions: ['Gunluk Yemek, Uyku ve Ilac Karnesi', 'Yetkili Kisiye Teslim QR Kilidi', 'Alerji Uyarisi ve Mutfak Hijyen Raporu'] },
    OKUL: { title: 'Dijital Sinif ve Ogrenci Guvenlik Panosu', color: '#4338ca', actions: ['Gunluk Odev ve Etkinlik Duyurusu', 'Aksam 10 Soruluk LGS/BILSEM Testi', 'Canta Guvenlik QR Konum Bildirimi'] },
    PARTI: { title: 'Teskilat Saha ve Sandik Koordinasyon Paneli', color: '#dc2626', actions: ['Mahalle Ziyareti GPS ve Fotograf Raporu', 'Sandik Basi Yoklama ve Tutanak Yukle', 'Vatandas Talep ve Gonullu Kayit'] },
    KAMU: { title: 'Belediye ve Kamu Hizmet Takip Paneli', color: '#0369a1', actions: ['Mahalle Temizlik ve Ariza Bildirimi', 'Personel Gorevde Yukselme Sinav Kocu', 'Nobet ve Vardiya Cizelgesi'] },
    AILE: { title: 'Aile, Grup ve Bireysel Guvenlik Kalkani', color: '#16a34a', actions: ['Hatali Park, Kayip Esya ve Evcil Hayvan Uyarisi', 'Ortak Hesap ve Altin Gunu Bolusturucu', 'Acil Durum ve Deprem Guvendeyim Bildirimi'] }
};

function isQuietHours() {
    const hour = parseInt(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul', hour: 'numeric', hour12: false }), 10);
    return hour >= 21 || hour < 9;
}

async function sendWhatsAppMessage(to, message) {
    console.log('[WHATSAPP -> ' + to + ']: ' + message);
    if (WHATSAPP_TOKEN === 'META_TOKEN_BURAYA') return;
    try {
        await axios.post('https://facebook.com' + PHONE_NUMBER_ID + '/messages', {
            messaging_product: 'whatsapp',
            to: to,
            type: 'text',
            text: { body: message }
        }, {
            headers: { Authorization: 'Bearer ' + WHATSAPP_TOKEN, 'Content-Type': 'application/json' }
        });
    } catch (err) {
        console.error('WhatsApp Gonderim Hatasi:', err.response ? err.response.data : err.message);
    }
}

async function getLiveRates() {
    try {
        const res = await axios.get('https://er-api.com', { timeout: 5000 });
        const usdTry = res.data && res.data.rates && res.data.rates.TRY ? res.data.rates.TRY.toFixed(2) : 'Guncel';
        const eurTry = res.data && res.data.rates && res.data.rates.EUR ? (res.data.rates.TRY / res.data.rates.EUR).toFixed(2) : 'Guncel';
        return 'Dolar: ' + usdTry + ' TL | Euro: ' + eurTry + ' TL';
    } catch (e) {
        return 'Piyasa kurlari aktif takip ediliyor';
    }
}

cron.schedule('0 5 * * *', async () => {
    const rates = await getLiveRates();
    const halUsers = Object.values(db.tenants).filter(t => t.active && t.sector === 'HAL');
    for (const h of halUsers) {
        await sendWhatsAppMessage(h.ownerPhone, 'GUNAYDIN ANTALYA HAL BULTENI (05:00)\n- Ihracat Kurlari: ' + rates + '\n- HKS kunyelerinizi ve soguk oda derece fotograflarinizi QR ekranindan onaylamayi unutmayin.');
    }
}, { timezone: 'Europe/Istanbul' });

cron.schedule('30 8 * * *', async () => {
    const rates = await getLiveRates();
    const targets = Object.values(db.tenants).filter(t => t.active && ['MUTEAHHIT', 'GALERI', 'RENTACAR', 'SIGORTA'].includes(t.sector));
    for (const t of targets) {
        await sendWhatsAppMessage(t.ownerPhone, 'GUNLUK SEKTOR VE EKONOMI RAPORU (08:30)\n- Canli Doviz: ' + rates + '\n- ' + t.name + ' gunluk saha ve musteri QR kontrolleriniz aktif durumdadir.');
    }
}, { timezone: 'Europe/Istanbul' });

const PRIVACY_GUARANTEE_TEXT = 'QRKALKAN GUVENLIK VE GIZLILIK GARANTISI\n- Numaraniz %100 Gizlidir: Telefonunuz hicbir firma, kurum veya partiyle paylasilmaz.\n- Sifir Rahatsizlik: Haftada en fazla 2 bildirim gonderilir, gece 21:00-09:00 arasi mesaj atilmaz.\n- Tek Tusla Iptal: Istediginiz an KAPAT yazarak durdurabilirsiniz.\n\nAvantajlari ve odullu anketleri acmak icin ONAY yazmaniz yeterlidir!';

app.get('/ping', (req, res) => res.send('QRKalkan 7/24 Aktif!'));

app.get('/webhook/meta', (req, res) => {
    if (req.query['hub.verify_token'] === VERIFY_TOKEN) return res.send(req.query['hub.challenge']);
    res.sendStatus(403);
});

app.post('/webhook/meta', async (req, res) => {
    const entry = req.body.entry && req.body.entry[0];
    const change = entry && entry.changes && entry.changes[0];

    if (change && change.field === 'comments' && change.value && change.value.text) {
        const commentText = change.value.text.toUpperCase();
        if (commentText.includes('BILGI') || commentText.includes('DENEME') || commentText.includes('FIYAT')) {
            console.log('Instagram yorumu yakalandi: Otomatik DM yonlendirmesi tetiklendi.');
        }
        return res.sendStatus(200);
    }

    const msgObj = change && change.value && change.value.messages && change.value.messages[0];
    if (!msgObj || !msgObj.text) return res.sendStatus(200);

    const from = msgObj.from;
    const text = msgObj.text.body.trim();
    const upperText = text.toUpperCase();

    let user = db.users.find(x => x.phone === from);
    if (!user) {
        user = { phone: from, sector: 'GENEL', adConsent: false, surveyConsent: false, surveyCount: 0, qrPuan: 100 };
        db.users.push(user);
        saveDB();
    }

    if (upperText.startsWith('IHTIYAC:')) {
        const detail = text.substring(8).trim();
        const reqId = Math.floor(1000 + Math.random() * 9000);
        db.requests[reqId] = { id: reqId, customerPhone: from, detail: detail, status: 'OPEN', createdAt: new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) };
        saveDB();
        await sendWhatsAppMessage(from, 'Talebiniz (#' + reqId + ') QRKalkan Cozum Merkezimize ulasti!\n"' + detail + '"\nEn guvenilir onayli cozum ortagimiz en kisa surede sizinle iletisime gececektir.');
        await sendWhatsAppMessage(ADMIN_PHONE, 'YENI MUSTERI IHTIYAC TALEBI (#' + reqId + ')\nMusteri Tel: ' + from + '\nIhtiyac: "' + detail + '"\n\nYonlendirmek Icin:\nIS-PASLA ' + reqId + ' | UstaTelefonu');
        return res.sendStatus(200);
    }

    if (upperText.startsWith('TAKAS-GONDER:')) {
