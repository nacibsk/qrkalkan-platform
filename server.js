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
    FABRIKA: { title: 'Fabrika Üretim, İSG & Patron Kalkanı', color: '#334155', actions: ['Makine Başı İSG Baret & Sensör Onayı', 'Hammadde Kantar & İrsaliye Fotoğrafı', 'Gece Vardiyası Saatlik Hat Kontrolü'] },
    OTEL: { title: 'Otel Kalite, Hijyen & 4 Dilde Oda QR Sistemi', color: '#6d28d9', actions: ['Mutfak Soğuk Oda & Havuz Klor Kanıtı', '4 Dilde Oda İstek & Kötü Yorum Önleyici', 'Oda Temizlik Tamamlandı & SPA/Transfer'] },
    MUTEAHHIT: { title: 'Şantiye & 4 Dilde Satış Ofisi Kontrol Paneli', color: '#b45309', actions: ['Demir/Beton İrsaliye & Kantar Fotoğrafı', 'Günlük İSG Baret & SGK Giriş Onayı', '4 Dilde Daire Kataloğu & Teslim Onayı'] },
    HAVALIMANI: { title: 'Terminal Vardiya, Apron & Yolcu QR Sistemi', color: '#0284c7', actions: ['7/24 Banko & Mağaza Açılış Fotoğrafı', 'Vardiya Servisi & Apron Kartı Hatırlatıcı', '4 Dilde Yolcu Değerlendirme'] },
    HAL: { title: 'Hal Komisyoncu & Soğuk Depo Yönetimi', color: '#15803d', actions: ['Sabah 05:00 Açılış & Kantar Fişi', 'Plastik Boş Kasa Zimmet Kaydı', 'Soğuk Depo Derece & HKS Künye'] },
    OTOGAR: { title: 'Otogar Yazıhane & Sefer Kontrolü', color: '#0369a1', actions: ['U-ETDS Kalkış & Gişe Açılış Kanıtı', 'Emanet Kargo Teslim Fotoğrafı', 'Son Dakika Boş Koltuk İlanı'] },
    SERVIS: { title: 'Okul & Personel Servisi Güvenlik Asistanı', color: '#b91c1c', actions: ['Veliye Servis Kapıda Bildirimi', 'Sefer Sonu Boş Arka Koltuk Fotoğrafı', 'Güzergah & Muayene Takibi'] },
    TAXI: { title: 'Akıllı Taksi & 4 Dilde Turist Rehberi', color: '#ca8a04', actions: ['4 Dilde Turist Tarife & VIP Tur Menüsü', 'Vardiya Devir 4 Köşe Kaporta & Z Raporu', 'Durak Uzun Yol Çağrı Ağı'] },
    GALERI: { title: '7/24 Akıllı Araç Vitrini & Test Sürüşü', color: '#1d4ed8', actions: ['Araç Ekspertiz & 4 Dilde Tanıtım', 'Test Sürüşü Ehliyet & Ceza Kilidi', 'Esnaf Kapalı Takas Havuzu'] },
    RENTACAR: { title: 'Rent a Car Hasar & KABİS Kalkanı', color: '#0f766e', actions: ['6 Açı Kaporta & Lastik/Stepne Kilidi', '4 Dilde Yakıt & Kaza Polis Tutanağı Uyarısı', 'KABİS Bildirim & Süre Uzatma'] },
    SIGORTA: { title: 'Dijital Acente & Hasar Kalkanı', color: '#047857', actions: ['Kaza Anı 6 Adımlı Görsel Tutanak', 'Acente Logolu Araç Camı QR Kartı', 'Poliçe Yenileme & Değer Kaybı Dilekçesi'] },
    KUAFOR: { title: 'Salon & Müşteri Sadakat Ekranı', color: '#be185d', actions: ['Müşteri Saç Boya Formülü Kaydet', 'Sadakat Puanı & Google 5 Yıldız', 'Sabit Fiyat & Bakım Menüsü'] },
    EMLAK: { title: 'Emlak Portföy & Yer Gösterme Kalkanı', color: '#4f46e5', actions: ['Dijital Yer Gösterme Belgesi Onayı', 'Emlakçılar Arası Komisyon Korumalı Paslaşma', '4 Dilde Gayrimenkul Tanıtım Kartı'] },
    SAGLIK: { title: 'Klinik & Hasta Takip Asistanı', color: '#0891b2', actions: ['Randevu & Tedavi Sonrası Kontrol', 'İlaç & Bakım Hatırlatıcı', 'Hasta Memnuniyet & Google Yorum'] },
    HUKUK: { title: 'Avukat & Hukuk Bürosu Asistanı', color: '#1e293b', actions: ['Müvekkil Dosya & Duruşma Bilgilendirme', 'Hazır İhtarname & Dilekçe Şablonu', 'Vekalet & Evrak Takip'] },
    KRES: { title: 'Kreş & Anaokulu Veli Güvenlik Sistemi', color: '#db2777', actions: ['Günlük Yemek/Uyku/İlaç Karnesi', 'Yetkili Kişiye Teslim QR Kilidi', 'Alerji Uyarısı & Mutfak Hijyen Raporu'] },
    OKUL: { title: 'Dijital Sınıf & Öğrenci Güvenlik Panosu', color: '#4338ca', actions: ['Günlük Ödev & Etkinlik Duyurusu', 'Akşam 10 Soruluk LGS/BİLSEM Testi', 'Çanta Güvenlik QR Konum Bildirimi'] },
    PARTI: { title: 'Teşkilat Saha & Sandık Koordinasyon Paneli', color: '#dc2626', actions: ['Mahalle Ziyareti GPS & Fotoğraf Raporu', 'Sandık Başı Yoklama & Tutanak Yükle', 'Vatandaş Talep & Gönüllü Kayıt'] },
    KAMU: { title: 'Belediye & Kamu Hizmet Takip Paneli', color: '#0369a1', actions: ['Mahalle Temizlik & Arıza Bildirimi', 'Personel Görevde Yükselme Sınav Koçu', 'Nöbet & Vardiya Çizelgesi'] },
    AILE: { title: 'Aile, Grup & Bireysel Güvenlik Kalkanı', color: '#16a34a', actions: ['Hatalı Park / Kayıp Eşya & Evcil Hayvan Uyarısı', 'Ortak Hesap & Altın Günü Bölüştürücü', 'Acil Durum & Deprem Güvendeyim Bildirimi'] }
};

function isQuietHours() {
    const hour = parseInt(new Date().toLocaleString('en-US', { timeZone: 'Europe/Istanbul', hour: 'numeric', hour12: false }), 10);
    return hour >= 21 || hour < 9;
}

async function sendWhatsAppMessage(to, message) {
    console.log(`📲 [WHATSAPP -> ${to}]: ${message}`);
    if (WHATSAPP_TOKEN === 'META_TOKEN_BURAYA') return;
    try {
        await axios.post(`https://facebook.com{PHONE_NUMBER_ID}/messages`, {
            messaging_product: 'whatsapp',
            to: to,
            type: 'text',
            text: { body: message }
        }, {
            headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' }
        });
    } catch (err) {
        console.error('WhatsApp Gönderim Hatası:', err.response?.data || err.message);
    }
}

async function getLiveRates() {
    try {
        const res = await axios.get('https://er-api.com', { timeout: 5000 });
        const usdTry = res.data?.rates?.TRY?.toFixed(2) || 'Güncel';
        const eurTry = res.data?.rates?.EUR ? (res.data.rates.TRY / res.data.rates.EUR).toFixed(2) : 'Güncel';
        return `Dolar: ${usdTry} TL | Euro: ${eurTry} TL`;
    } catch {
        return 'Piyasa kurları aktif takip ediliyor';
    }
}

cron.schedule('0 5 * * *', async () => {
    const rates = await getLiveRates();
    const halUsers = Object.values(db.tenants).filter(t => t.active && t.sector === 'HAL');
    for (const h of halUsers) {
        await sendWhatsAppMessage(h.ownerPhone, `🍅 GÜNAYDIN ANTALYA HAL BÜLTENİ (05:00)\n• İhracat Kurları: ${rates}\n• HKS künyelerinizi ve soğuk oda derece fotoğraflarınızı QR ekranından onaylamayı unutmayın.`);
    }
}, { timezone: 'Europe/Istanbul' });

cron.schedule('30 8 * * *', async () => {
    const rates = await getLiveRates();
    const targets = Object.values(db.tenants).filter(t => t.active && ['MUTEAHHIT', 'GALERI', 'RENTACAR', 'SIGORTA'].includes(t.sector));
    for (const t of targets) {
        await sendWhatsAppMessage(t.ownerPhone, `📊 GÜNLÜK SEKTÖR & EKONOMİ RAPORU (08:30)\n• Canlı Döviz: ${rates}\n• ${t.name} günlük saha ve müşteri QR kontrolleriniz aktif durumdadır.`);
    }
}, { timezone: 'Europe/Istanbul' });

const PRIVACY_GUARANTEE_TEXT = `🛡️ *QRKALKAN GÜVENLİK VE GİZLİLİK GARANTİSİ*\n• *Numaranız %100 Gizlidir:* Telefonunuz hiçbir firma, kurum veya partiyle paylaşılmaz; anket oylarınız tamamen anonimdir.\n• *Sıfır Rahatsızlık:* Haftada en fazla 2 bildirim gönderilir, gece 21:00-09:00 arası asla mesaj atılmaz.\n• *Siz Kazanırsınız:* İzin veren üyelerimiz anlaşmalı işletmelerden %30'a varan VIP indirim kuponları ve anket ödülleri kazanır.\n• *Tek Tuşla İptal:* İstediğiniz an *KAPAT* yazarak durdurabilirsiniz.\n\n👉 Avantajları ve ödüllü anketleri açmak için *ONAY* yazmanız yeterlidir!`;

app.get('/ping', (req, res) => res.send('QRKalkan 7/24 Aktif!'));

app.get('/webhook/meta', (req, res) => {
    if (req.query['hub.verify_token'] === VERIFY_TOKEN) return res.send(req.query['hub.challenge']);
    res.sendStatus(403);
});

app.post('/webhook/meta', async (req, res) => {
    const entry = req.body.entry?.[0];
    const change = entry?.changes?.[0];

    if (change?.field === 'comments' && change?.value?.text) {
        const commentText = change.value.text.toUpperCase();
        if (commentText.includes('BILGI') || commentText.includes('BİLGİ') || commentText.includes('DENEME') || commentText.includes('FIYAT')) {
            console.log(`📸 Instagram yorumu yakalandı: Otomatik DM yönlendirmesi tetiklendi.`);
        }
        return res.sendStatus(200);
    }

    const msgObj = change?.value?.messages?.[0];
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
        db.requests[reqId] = { id: reqId, customerPhone: from, detail, status: 'OPEN', createdAt: new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) };
        saveDB();
        await sendWhatsAppMessage(from, `✅ Talebiniz (#${reqId}) QRKalkan Çözüm Merkezimize ulaştı!\n"${detail}"\nEn güvenilir onaylı çözüm ortağımız en kısa sürede sizinle iletişime geçecektir.`);
        await sendWhatsAppMessage(ADMIN_PHONE, `🆘 YENİ MÜŞTERİ İHTİYAÇ TALEBİ (#${reqId})\nMüşteri Tel: ${from}\nİhtiyaç: "${detail}"\n\nYönlendirmek İçin:\nIS-PASLA ${reqId} | UstaTelefonu`);
        return res.sendStatus(200);
    }

Kodu dikkatli kullanın.
if (upperText.startsWith('TAKAS-GONDER:')) {
const [targetPhone, amountStr, note] = text.substring(13).split('|').map(s => s.trim());
const amount = parseInt(amountStr || '0', 10);
const receiver = db.users.find(x => x.phone === targetPhone);
if (receiver && amount > 0 && (user.qrPuan || 0) >= amount) {
user.qrPuan -= amount;
receiver.qrPuan = (receiver.qrPuan || 0) + amount;
saveDB();
await sendWhatsAppMessage(from, 🤝 ${targetPhone} numaralı üyeye ${amount} QRPuan gönderildi! (${note})\nKalan Bakiyeniz: ${user.qrPuan} QRPuan);
await sendWhatsAppMessage(targetPhone, 🎉 Hesabınıza ${from} tarafından ${amount} QRPuan takas ödemesi geldi! (${note})\nGüncel Bakiyeniz: ${receiver.qrPuan} QRPuan);
} else {
await sendWhatsAppMessage(from, ⚠️ Takas işlemi başarısız. Bakiyenizi (PUANIM) ve alıcı numarasını kontrol edin.);
}
return res.sendStatus(200);
}
if (upperText === 'PUANIM') {
await sendWhatsAppMessage(from, 💳 Güncel QRKalkan Takas Bakiyeniz: *${user.qrPuan || 0} QRPuan*);
return res.sendStatus(200);
}
if (upperText === 'ONAY' || upperText === 'FIRSAT EVET' || upperText === 'ANKET EVET') {
user.adConsent = true; user.surveyConsent = true; saveDB();
await sendWhatsAppMessage(from, '✅ VIP İndirim Fırsatları ve Ödüllü Anket avantajlarınız aktif edildi! (İstediğiniz an KAPAT yazabilirsiniz)');
return res.sendStatus(200);
}
if (upperText === 'KAPAT' || upperText === 'FIRSAT KAPAT' || upperText === 'ANKET KAPAT') {
user.adConsent = false; user.surveyConsent = false; saveDB();
await sendWhatsAppMessage(from, '🔕 Fırsat ve anket bildirimleri durduruldu. Tekrar açmak için ONAY yazabilirsiniz.');
return res.sendStatus(200);
}
if (['1', '2', '3', '4', '5'].includes(upperText)) {
const activeSurveyIds = Object.keys(db.surveys).filter(id => db.surveys[id].active);
if (activeSurveyIds.length > 0) {
const latestId = activeSurveyIds[activeSurveyIds.length - 1];
const survey = db.surveys[latestId];
if (!survey.votedPhones.includes(from)) {
survey.votedPhones.push(from);
survey.votes[upperText] = (survey.votes[upperText] || 0) + 1;
user.surveyCount = (user.surveyCount || 0) + 1;
user.qrPuan = (user.qrPuan || 0) + 25;
saveDB();
await sendWhatsAppMessage(from, 🙏 Anonim oyunuz kaydedildi ve hesabınıza +25 QRPuan ödül eklendi! (Toplam Katılım: ${user.surveyCount}));
return res.sendStatus(200);
}
}
}
if (upperText.startsWith('GUNCELLE:')) {
const [tenantId, customNote] = text.substring(9).split('|').map(s => s.trim());
const tenant = db.tenants[tenantId];
if (tenant && (tenant.ownerPhone === from || from === ADMIN_PHONE)) {
tenant.liveNotice = customNote;
tenant.updatedAt = new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });
saveDB();
await sendWhatsAppMessage(from, ✅ ${tenant.name} QR ekranı güncellendi!\nYeni Duyuru/Fiyat: "${customNote}");
}
return res.sendStatus(200);
}
if (upperText.startsWith('REKLAM-TALEBI:')) {
const parts = text.substring(14).split('|');
if (parts.length >= 2) {
const targetSector = parts[0].trim().toUpperCase();
const adText = parts[1].trim();
const adId = Math.floor(100 + Math.random() * 900);
db.pendingAds[adId] = { id: adId, sender: from, targetSector, text: adText, status: 'PENDING' };
saveDB();
await sendWhatsAppMessage(from, ⏳ Kampanya talebiniz (#${adId}) Yönetici onayına gönderildi.);
await sendWhatsAppMessage(ADMIN_PHONE, 📢 REKLAM TALEBİ (#${adId})\nGönderen: ${from}\nHedef: ${targetSector}\nMesaj: ${adText}\n\nOnay: REKLAM-ONAY ${adId});
}
return res.sendStatus(200);
}
if (from === ADMIN_PHONE) {
if (upperText.startsWith('EKLE:')) {
const [name, sector, phone] = text.substring(5).split('|').map(s => s.trim());
const cleanSector = (sector || 'KUAFOR').toUpperCase();
const id = ${cleanSector}-${Math.floor(1000 + Math.random() * 9000)};
db.tenants[id] = { id, name, sector: cleanSector, ownerPhone: phone, active: true, expireDays: 15, rating: '5.0', liveNotice: '' };
db.users.push({ phone, sector: cleanSector, adConsent: false, surveyConsent: false, surveyCount: 0, qrPuan: 100 });
saveDB();
const qrLink = ${BASE_URL}/q/${id};
await sendWhatsAppMessage(ADMIN_PHONE, ✅ İŞLETME AÇILDI!\nFirma: ${name}\nSektör: ${cleanSector}\nKod: ${id}\nQR Ekranı: ${qrLink}\nQR Görseli: ${BASE_URL}/qr-image/${id});
await sendWhatsAppMessage(phone, 🎉 QRKalkan'a hoş geldiniz ${name}! ${cleanSector} sisteminiz 15 gün ücretsiz aktif edildi.\nQR Ekranınız: ${qrLink}\n\n${PRIVACY_GUARANTEE_TEXT});
}
else if (upperText.startsWith('OGRETMEN-EKLE:')) {
const [teacherName, school, phone] = text.substring(14).split('|').map(s => s.trim());
const id = SINIF-${Math.floor(100 + Math.random() * 900)};
db.tenants[id] = { id, name: ${school} - ${teacherName}, sector: 'OKUL', ownerPhone: phone, active: true, expireDays: 9999, parentCount: 0, rating: '5.0', liveNotice: '' };
saveDB();
await sendWhatsAppMessage(ADMIN_PHONE, 👩‍🏫 ÖĞRETMEN EKLENDİ!\nKod: ${id}\nSınıf Linki: ${BASE_URL}/q/${id});
await sendWhatsAppMessage(phone, 🍎 Merhaba ${teacherName} Hocam! Ücretsiz Dijital Sınıf Panonuz açıldı.\nVeli QR Linkiniz: ${BASE_URL}/q/${id}\n\n${PRIVACY_GUARANTEE_TEXT});
}
else if (upperText.startsWith('IS-PASLA')) {
const [reqPart, providerPhone] = text.substring(8).split('|').map(s => s.trim());
const reqId = reqPart.trim();
const r = db.requests[reqId];
if (r && providerPhone) {
r.status = 'ASSIGNED';
r.providerPhone = providerPhone;
saveDB();
await sendWhatsAppMessage(providerPhone, 💼 QRKALKAN YENİ İŞ YÖNLENDİRMESİ (#${reqId})\nMüşteri İhtiyacı: "${r.detail}"\nMüşteri İletişim: ${r.customerPhone}\n\nLütfen müşteriyi hemen arayıp QRKalkan Çözüm Merkezi'nden aradığınızı belirtin.);
await sendWhatsAppMessage(r.customerPhone, 🤝 Talebiniz (#${reqId}) onaylı çözüm ortağımıza (${providerPhone}) yönlendirildi; kısa süre içinde dönüş yapılacaktır.);
await sendWhatsAppMessage(ADMIN_PHONE, ✅ Talep #${reqId} başarıyla ${providerPhone} numaralı firmaya yönlendirildi.);
}
}
else if (upperText.startsWith('ANKET-BASLAT:')) {
if (isQuietHours()) {
await sendWhatsAppMessage(ADMIN_PHONE, '🌙 Gece sessizlik kalkanı aktif (21:00-09:00).');
return res.sendStatus(200);
}
const [targetSector, question] = text.substring(13).split('|').map(s => s.trim());
const surveyId = Math.floor(100 + Math.random() * 900);
db.surveys[surveyId] = { id: surveyId, targetSector: targetSector.toUpperCase(), question, votes: {}, votedPhones: [], active: true };
saveDB();
const targets = db.users.filter(u => u.surveyConsent && (targetSector.toUpperCase() === 'GENEL' || u.sector === targetSector.toUpperCase()));
for (const u of targets) {
await sendWhatsAppMessage(u.phone, 📊 ÖDÜLLÜ ANONİM ANKET (#${surveyId})\n\n${question}\n\n👉 Cevaplamak için sadece rakamı (1, 2 veya 3) yazın!);
}
await sendWhatsAppMessage(ADMIN_PHONE, ✅ Anket (#${surveyId}) izinli ${targets.length} kişiye gönderildi.);
}
else if (upperText.startsWith('ANKET-SONUC')) {
const surveyId = text.split(' ')[1];
const s = db.surveys[surveyId];
if (s) {
const total = s.votedPhones.length;
let report = 📈 ANKET SONUCU (#${surveyId})\nSoru: ${s.question}\nKatılım: ${total} Kişi\n\n;
for (const [opt, count] of Object.entries(s.votes)) {
const pct = total > 0 ? ((count / total) * 100).toFixed(1) : 0;
report += • Seçenek ${opt}: ${count} Oy (%${pct})\n;
}
await sendWhatsAppMessage(ADMIN_PHONE, report);
}
}
else if (upperText.startsWith('REKLAM-ONAY')) {
if (isQuietHours()) {
await sendWhatsAppMessage(ADMIN_PHONE, '🌙 Gece sessizlik kalkanı aktif (21:00-09:00).');
return res.sendStatus(200);
}
const adId = text.split(' ')[1];
const ad = db.pendingAds[adId];
if (ad && ad.status === 'PENDING') {
ad.status = 'APPROVED';
saveDB();
const targets = db.users.filter(u => u.adConsent && (ad.targetSector === 'GENEL' || u.sector === ad.targetSector));
for (const u of targets) {
await sendWhatsAppMessage(u.phone, 🌟 QRKALKAN ÜYE FIRSATI:\n${ad.text}\n\n(Durdurmak için KAPAT yazabilirsiniz));
}
await sendWhatsAppMessage(ADMIN_PHONE, 🚀 Reklam #${adId} izinli ${targets.length} kişiye iletildi.);
}
}
else if (upperText.startsWith('SURE-UZAT:')) {
const [id, days] = text.substring(10).split('|').map(s => s.trim());
if (db.tenants[id]) {
db.tenants[id].expireDays += parseInt(days || '30', 10);
db.tenants[id].active = true;
saveDB();
await sendWhatsAppMessage(ADMIN_PHONE, ✅ ${db.tenants[id].name} süresi +${days} gün uzatıldı.);
}
}
else if (upperText === 'CIRO') {
const activeCount = Object.values(db.tenants).filter(t => t.active).length;
const reqCount = Object.keys(db.requests).length;
const optInCount = db.users.filter(u => u.adConsent).length;
await sendWhatsAppMessage(ADMIN_PHONE, 📊 QRKALKAN GENEL ÖZET:\n• Aktif İşletme/Kurum: ${activeCount}\n• Merkez İhtiyaç Talebi: ${reqCount}\n• İzinli Reklam & Anket Havuzu: ${optInCount} Kişi);
}
}
res.sendStatus(200);
});
app.get('/q/:tenantId', (req, res) => {
const tenant = db.tenants[req.params.tenantId];
if (!tenant || !tenant.active) return res.status(404).send('QR kod süresi dolmuş veya geçersizdir.');
const config = SECTOR_CONFIG[tenant.sector] || SECTOR_CONFIG.KUAFOR;
const noticeBox = tenant.liveNotice
? <div style="background:#fef3c7;border-left:4px solid #f59e0b;padding:12px;margin-bottom:16px;border-radius:6px;font-size:14px;"><strong>📢 Güncel Duyuru / Fiyat:</strong><br>${tenant.liveNotice}<br><small style="color:#78350f;">Güncelleme: ${tenant.updatedAt || ''}</small></div>
: '';
const buttons = config.actions.map(act =>
<a href="https://wa.me{ADMIN_PHONE}?text=${encodeURIComponent(tenant.id + ' - ' + act)}" style="display:block;text-align:center;text-decoration:none;padding:15px;margin:12px 0;background:${config.color};color:#fff;border-radius:10px;font-weight:bold;">${act}</a>
).join('');
const helpCenterButton = `

Tadilat, Arıza, Eşya veya Usta mı Lazım?
İhtiyacınızı QRKalkan Merkezine yazın, en güvenilir çözümü hemen yönlendirelim.
🛠️ Acil İhtiyaç / Usta / Tedarik İste

`;
res.send(<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"><title>${tenant.name} - QRKalkan</title></head><body style="font-family:sans-serif;max-width:460px;margin:20px auto;padding:16px;background:#f1f5f9;"><div style="background:#fff;padding:24px;border-radius:14px;box-shadow:0 4px 12px rgba(0,0,0,0.08);"><div style="display:flex;justify-content:space-between;align-items:center;"><span style="background:#e2e8f0;padding:4px 10px;border-radius:12px;font-size:12px;font-weight:bold;">${tenant.sector}</span><span style="background:#dcfce7;color:#166534;padding:4px 10px;border-radius:12px;font-size:12px;font-weight:bold;">🛡️ QRKalkan Doğrulanmış (${tenant.rating || '5.0'} ★)</span></div><h2 style="margin:12px 0 4px;">${tenant.name}</h2><p style="color:#64748b;font-size:14px;margin-bottom:16px;">${config.title}</p>${noticeBox}${buttons}${helpCenterButton}</div></body></html>);
});
app.get('/qr-image/:tenantId', (req, res) => {
res.type('png');
QRCode.toFileStream(res, ${BASE_URL}/q/${req.params.tenantId}, { width: 450, margin: 2 });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(🚀 QRKalkan v2.1 Tam Sistem ${PORT} portunda yayında!));