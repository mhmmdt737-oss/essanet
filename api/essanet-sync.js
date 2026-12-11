// Vercel Serverless Function: /api/essanet-sync
// Required Environment Variables:
// ESSANET_SYNC_TOKEN = token rahasia yang disimpan di Apps Script Script Properties
// ESSANET_SHEETS_URL = URL Web App Google Apps Script yang berakhiran /exec

const SHEETS_URL = process.env.ESSANET_SHEETS_URL;
const SYNC_TOKEN = process.env.ESSANET_SYNC_TOKEN;

function cleanClient(client) {
  if (!client || !client.code) throw new Error('Data klien atau ID pelanggan tidak lengkap.');
  return {
    code: String(client.code),
    name: String(client.name || ''),
    wa: String(client.wa || ''),
    village: String(client.village || ''),
    address: String(client.address || ''),
    packageName: String(client.packageName || ''),
    fee: Number(client.fee || 0),
    ssid: String(client.ssid || ''),
    activationDate: String(client.activationDate || ''),
    billingStatus: String(client.billingStatus || ''),
    status: String(client.status || '')
  };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, message: 'Method not allowed' });
  }

  if (!SHEETS_URL || !SYNC_TOKEN) {
    return res.status(500).json({ ok: false, message: 'Pengaturan Google Sheets di Vercel belum lengkap.' });
  }

  try {
    const input = req.body || {};
    const action = input.action;
    const payload = { token: SYNC_TOKEN, action };

    if (action === 'upsert') {
      payload.client = cleanClient(input.client);
    } else if (action === 'delete') {
      if (!input.code) throw new Error('ID pelanggan untuk dihapus tidak ditemukan.');
      payload.code = String(input.code);
    } else if (action === 'sync_all') {
      if (!Array.isArray(input.clients)) throw new Error('Daftar klien tidak valid.');
      payload.clients = input.clients.map(cleanClient);
    } else {
      throw new Error('Action tidak dikenal.');
    }

    const form = new URLSearchParams({ payload: JSON.stringify(payload) });
    const upstream = await fetch(SHEETS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: form.toString(),
      redirect: 'follow'
    });
    const responseText = await upstream.text();
    let result;
    try { result = JSON.parse(responseText); }
    catch (_) { throw new Error('Respons Google Apps Script tidak terbaca. Pastikan deployment Web App aktif dan aksesnya Anyone.'); }

    if (!upstream.ok || !result.ok) {
      return res.status(502).json({ ok: false, message: result.message || 'Google Sheets menolak sinkronisasi.' });
    }
    return res.status(200).json(result);
  } catch (error) {
    return res.status(400).json({ ok: false, message: error.message || 'Terjadi kesalahan sinkronisasi.' });
  }
};

