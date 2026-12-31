# Fisilti

![Manifest V3](https://img.shields.io/badge/Manifest-V3-fb542b?style=flat-square)
![Browser](https://img.shields.io/badge/Brave%20%7C%20Chrome-uyumlu-1a1d24?style=flat-square)
![Version](https://img.shields.io/badge/Version-2.2.0-22c55e?style=flat-square)
![License](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-3b82f6?style=flat-square)

**Fisilti**, seçtiğin sitelerin, profillerin ve belirli URL sorgularının **Brave** ve **Google Chrome** tarayıcı geçmişinde görünmesini gerçek zamanlı olarak engelleyen hafif bir tarayıcı eklentisidir. Çerezlerine ve oturumlarına dokunmaz — hesapların açık kalır, yalnızca seçtiğin izler sessizce geçmişten kaldırılır.

> **Fisilti** is a lightweight Manifest V3 extension for **Brave** and **Google Chrome** that silently removes selected websites, profile pages, and query-specific URLs from your browser history in real time — while keeping your logins and cookies intact.

---

## Özellikler (v2.2.0)

- **Gerçek zamanlı temizleme:** `history.onVisited` ile yeni ziyaretleri anında siler; YouTube, X ve Instagram gibi SPA sitelerde sayfa içi geçişleri de yakalar.
- **Hassas kural eşleşmesi:**
  - **Alan adı:** `youtube.com` → alt alan adları dahil (`m.youtube.com`, `studio.youtube.com`, ...)
  - **Sayfa / profil:** `x.com/kullanici` → yalnızca o profil ve alt sayfaları
  - **Sorgu parametreli URL:** `youtube.com/watch?v=...` → yalnızca ilgili parametreye sahip adresler
- **Geniş hızlı ekle listesi:** 6 kategoride (`Sosyal`, `Video & Müzik`, `Forum & Sözlük`, `Mesaj & Mail`, `Yapay Zeka`, `Alışveriş`) **31 popüler site** ve **12 otomatik alias grubu** (`x.com` ↔ `twitter.com`/`t.co`, `youtube.com` ↔ `youtu.be`, `instagram.com` ↔ `instagr.am`, ...).
- **Silinenleri Gör (RAM tabanlı, opsiyonel):** Varsayılan kapalıdır. Açıldığında yalnızca `chrome.storage.session` (bellek) içinde maskeli olarak (`x.com/••••••`) tutulur, satır bazlı göz ikonuyla açılıp gizlenebilir ve tarayıcı kapanınca otomatik silinir.
- **İndirme geçmişi temizliği (`downloads` — opsiyonel izin):** Diskteki dosyayı silmeden, eşleşen indirmelerin yalnızca liste kaydını temizler.
- **Popup PIN kilidi:** Tuzlu `PBKDF2-SHA256` (100.000 iterasyon) doğrulamasıyla 4–6 haneli PIN koruması; kilit açma durumu yalnızca `chrome.storage.session` içinde tutulur.
- **Zamanlanmış kurallar (`Aktif Saatler`):** Başlangıç/bitiş saati ve gün seçimiyle çalışır; gece yarısını aşan aralıkları (`22:00–07:00`) destekler.
- **Otomatik Gizli Pencere yönlendirmesi:** Eşleşen siteler normal sekmeden kapatılıp açık gizli pencereye (veya yeni gizli pencereye) yönlendirilir.
- **Arama Motoru Gizleyici:** `Google Arama`, `Brave Search`, `Bing`, `DuckDuckGo`, `Yandex`, `Yahoo` ve `YouTube Arama` seçilerek ilgili aramalar geçmişten gizlenir (`Gmail`, `Drive`, `Docs`, `Gemini` gibi alt servisler etkilenmez).
- **Sessiz Link Arındırıcı:** `utm_*`, `fbclid`, `gclid`, `igsh`, `si` vb. takip kodlu ziyaretleri geçmişten temizler; dahili araçla linkleri yapıştırıp tek tıkla temizlenmiş halini kopyalamanı sağlar.
- **Geçici duraklatma & klavye kısayolları:**
  - `Alt+Shift+S` — Korumayı 15 dk duraklat / devam ettir
  - `Alt+Shift+X` — Eşleşen mevcut geçmişi hemen temizle
- **Sadece Bugünlük / Süreli Kurallar:** Kural eklerken `Kalıcı`, `Bugün`, `3 gün` veya `1 hafta` seçilebilir; süresi dolan kurallar otomatik temizlenir.
- **Kural bazlı aç / kapa anahtarı:** Bir kuralı silmeden geçici olarak pasife alıp tekrar aktif edebilirsin.
- **Kural bazlı sayaçlar** (tek tıkla **Sıfırla** butonuyla), **JSON içe / dışa aktarma**, **Gece / Gündüz modu** ve **Türkçe / İngilizce (`TR / EN`) dil seçeneği**.

---

## Kurulum (Brave & Chrome)

1. Bu repoyu indir (veya `git clone https://github.com/Nazmicanyrs/Fisilti.git`).
2. Tarayıcında `brave://extensions` veya `chrome://extensions` adresini aç.
3. Sağ üstteki **Geliştirici modu**nu aç.
4. **Paketlenmemiş öğe yükle** butonuna tıklayıp proje klasörünü seç.
5. **Fisilti**'yi araç çubuğuna sabitle ve istediğin siteleri ekle.
6. *(İsteğe bağlı)* Otomatik gizli pencere yönlendirmesi için `Uzantılar → Fisilti → Ayrıntılar → Gizli modda izin ver` ayarını aç.

---

## Gizlilik

- **Sıfır veri toplama:** Hiçbir veri dış sunucuya gönderilmez.
- **Yerel depolama:** Kurallar, zamanlama, tema tercihi ve tuzlu PIN özeti yalnızca `chrome.storage.local` içinde tutulur.
- **Geçici bellek:** Opsiyonel "Silinenleri Gör" günlüğü ve PIN kilit açma durumu diske yazılmaz; yalnızca bellek (`chrome.storage.session`) üzerinde durur ve tarayıcı kapandığında sıfırlanır.

---

## Lisans

Copyright (c) 2026-2027 Nazmicanyrs

Bu proje **[PolyForm Noncommercial License 1.0.0](LICENSE)** ile lisanslanmıştır.

- Ücretsiz olarak kullanabilir, inceleyebilir ve ticari olmayan amaçlarla katkıda bulunabilirsin.
- **Ücretli satış, abonelik, reklam destekli dağıtım ve her türlü ticari kullanım kesinlikle yasaktır.**
