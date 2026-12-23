import { useState } from 'react';
import { isSale } from '../config/adblueMileage';

const dayMs = 86400000;

const drafts = {
  Malayalam: 'ചേട്ടാ, ഇന്ന് രാത്രി 12 മണി കഴിഞ്ഞാൽ ഞങ്ങളുടെ AdBlue സ്റ്റേഷൻ അടച്ചിരിക്കും. നാളെ രാവിലെ വീണ്ടും തുറക്കും. രാത്രി AdBlue വേണമെങ്കിൽ 12 മണിക്ക് മുൻപ് വന്നോളൂ.',
  Tamil: 'அண்ணா, இன்னைக்கு ராத்திரி 12 மணிக்கு எங்க AdBlue ஸ்டேஷனை மூடிடுவோம். நாளைக்கு காலையில மறுபடியும் திறப்போம். ராத்திரி AdBlue தேவைப்பட்டா 12 மணிக்கு முன்னாடி வந்துடுங்க.',
};

export function getClosureCustomers(customers, fills, now) {
  const visits = new Map();
  for (const fill of fills) {
    if (!isSale(fill) || !fill.vehicle || !fill.ts) continue;
    const time = Date.parse(fill.ts);
    if (!Number.isFinite(time) || time > now || now - time > 90 * dayMs) continue;
    const key = fill.vehicle.trim().toUpperCase();
    if (!visits.has(key)) visits.set(key, new Map());
    const date = new Date(time).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
    const dates = visits.get(key);
    const lastVisit = dates.get(date);
    if (!lastVisit || time > lastVisit.time) dates.set(date, { time, fill });
  }

  const candidates = [];
  for (const customer of customers) {
    const key = customer.vehicle?.trim().toUpperCase();
    const recent = [...(visits.get(key)?.values() ?? [])].sort((a, b) => b.time - a.time).slice(0, 6);
    if (recent.length < 4) continue;
    const gaps = recent.slice(1).map((visit, i) => (recent[i].time - visit.time) / dayMs).sort((a, b) => a - b);
    const midpoint = Math.floor(gaps.length / 2);
    const usual = gaps.length % 2 ? gaps[midpoint] : (gaps[midpoint - 1] + gaps[midpoint]) / 2;
    const elapsed = (now - recent[0].time) / dayMs;
    const consistent = gaps.filter(gap => gap >= usual / 2 && gap <= usual * 1.5).length;
    if (usual > 21 || consistent < Math.ceil(gaps.length * 0.75) ||
        elapsed + 0.5 < usual * 0.65 || elapsed > Math.min(30, usual * 1.5)) continue;
    const rawPhone = String(recent[0].fill.driver_ph || customer.phone || '').replace(/\D/g, '');
    const localPhone = rawPhone.replace(/^(?:91|0)(?=[6-9]\d{9}$)/, '');
    if (!/^[6-9]\d{9}$/.test(localPhone)) continue;
    candidates.push({
      vehicle: key,
      phone: '91' + localPhone,
      state: recent[0].fill.state || customer.state,
      usual,
      elapsed,
    });
  }
  candidates.sort((a, b) => Math.abs(1 - a.elapsed / a.usual) - Math.abs(1 - b.elapsed / b.usual));
  return [...new Map(candidates.slice().reverse().map(candidate => [candidate.phone, candidate])).values()].reverse();
}

export default function ClosureNotice({ customers, fills, noticeTime }) {
  const [messages, setMessages] = useState(drafts);
  const shortlist = noticeTime ? getClosureCustomers(customers, fills, noticeTime) : [];

  return (
    <section className="card card-pad" aria-label="Customers due for refill">
      <div className="page-header" style={{ alignItems: 'flex-start', marginBottom: 12 }}>
        <div>
          <h2 style={{ fontSize: 17, margin: 0 }}>Customers due for refill</h2>
          <div className="page-sub">
            {shortlist.length} {shortlist.length === 1 ? 'contact' : 'contacts'} close to their usual refill date
          </div>
        </div>
      </div>
      {shortlist.length === 0 && <p>No regular customers are due in this refill window.</p>}
      {shortlist.map(({ vehicle, phone, state, usual, elapsed }) => {
        const preferred = state === 'Tamil Nadu' ? 'Tamil' : 'Malayalam';
        const alternate = preferred === 'Tamil' ? 'Malayalam' : 'Tamil';
        return (
          <div key={phone} style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '12px 0', borderTop: '1px solid var(--border)' }}>
            <div>
              <strong>{vehicle}</strong>
              <div className="page-sub">
                Last fill {elapsed.toFixed(1)} days ago · Usually every {usual.toFixed(1)} days
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[preferred, alternate].map(language => (
                <a className={`btn ${language === preferred ? 'btn-primary' : 'btn-outline'}`}
                  key={language} target="_blank" rel="noopener noreferrer"
                  aria-label={`Open ${language} WhatsApp draft for ${vehicle}`}
                  href={`https://wa.me/${phone}?text=${encodeURIComponent(messages[language])}`}>
                  {language}
                </a>
              ))}
            </div>
          </div>
        );
      })}
      <details style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>
        <summary style={{ cursor: 'pointer' }}>Edit overnight closure message</summary>
        <p>Each language button opens WhatsApp with a draft ready to review.</p>
        {Object.entries(messages).map(([language, message]) => (
          <label className="fg" key={language}>
            {language}
            <textarea rows={3} value={message} onChange={event => setMessages({
              ...messages,
              [language]: event.target.value,
            })} />
          </label>
        ))}
      </details>
    </section>
  );
}
