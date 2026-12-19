# Fisilti

![Manifest V3](https://img.shields.io/badge/Manifest-V3-fb542b?style=flat-square)
![Browser](https://img.shields.io/badge/Brave%20%7C%20Chrome-uyumlu-1a1d24?style=flat-square)
![License](https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-3b82f6?style=flat-square)

**Fisilti**, seçtiğin sitelerin, profillerin ve belirli URL sorgularının **Brave** ve **Google Chrome** tarayıcı geçmişinde görünmesini gerçek zamanlı olarak engelleyen hafif bir tarayıcı eklentisidir. Çerezlerine ve oturumlarına dokunmaz — hesapların açık kalır, yalnızca seçtiğin izler sessizce geçmişten kaldırılır.

> **Fisilti** is a lightweight Manifest V3 extension for **Brave** and **Google Chrome** that silently removes selected websites, profile pages, and query-specific URLs from your browser history in real time — while keeping your logins and cookies intact.

---

## Özellikler (v1.5.0)

- **Gerçek zamanlı temizleme:** `history.onVisited` ile yeni ziyaretleri anında siler; YouTube, X ve Instagram gibi SPA sitelerde sayfa içi geçişleri de yakalar.
- **Hassas kural eşleşmesi:**
  - **Alan adı:** `youtube.com` → alt alan adları dahil (`m.youtube.com`, `studio.youtube.com`, ...)
  - **Sayfa / profil:** `x.com/kullanici` → yalnızca o profil ve alt sayfaları
  - **Sorgu parametreli URL:** `youtube.com/watch?v=...` → yalnızca ilgili parametreye sahip adresler
- **Geniş hızlı ekle listesi:** 6 kategoride (`Sosyal`, `Video & Müzik`, `Forum & Sözlük`, `Mesaj & Mail`, `Yapay Zeka`, `Alışveriş`) **31 popüler site** ve **12 otomatik alias grubu** (`x.com` ↔ `twitter.com`/`t.co`, `youtube.com` ↔ `youtu.be`, `instagram.com` ↔ `instagr.am`, ...).
- **Silinenleri Gör (RAM tabanlı, opsiyonel):** Varsayılan kapalıdır. Açıldığında yalnızca `chrome.storage.session` (bellek) içinde maskeli olarak (`x.com/••••••`) tutulur, satır bazlı göz ikonuyla açılıp gizlenebilir ve tarayıcı kapanınca otomatik silinir.
- **Geçici duraklatma & klavye kısayolları:**
  - `Alt+Shift+S` — Korumayı 15 dk duraklat / devam ettir
  - `Alt+Shift+X` — Eşleşen mevcut geçmişi hemen temizle
- **Kural bazlı sayaçlar** ve **JSON içe / dışa aktarma**.
- **Gece / Gündüz modu** (tercihin tarayıcında kalıcı olarak saklanır).

---

## Kurulum (Brave & Chrome)

1. Bu repoyu indir (veya `git clone https://github.com/Nazmicanyrs/Fisilti.git`).
2. Tarayıcında `brave://extensions` veya `chrome://extensions` adresini aç.
3. Sağ üstteki **Geliştirici modu**nu aç.
4. **Paketlenmemiş öğe yükle** butonuna tıklayıp proje klasörünü seç.
5. **Fisilti**'yi araç çubuğuna sabitle ve istediğin siteleri ekle.

---

## Gizlilik

- **Sıfır veri toplama:** Hiçbir veri dış sunucuya gönderilmez.
- **Yerel depolama:** Kurallar ve tema tercihi yalnızca `chrome.storage.local` içinde tutulur.
- **Geçici günlük:** Opsiyonel "Silinenleri Gör" günlüğü diske yazılmaz; yalnızca bellek (`chrome.storage.session`) üzerinde durur ve tarayıcı kapandığında sıfırlanır.

---

## Lisans

Copyright (c) 2026 Nazmicanyrs

Bu proje **[PolyForm Noncommercial License 1.0.0](LICENSE)** ile lisanslanmıştır.

- Ücretsiz olarak kullanabilir, inceleyebilir ve ticari olmayan amaçlarla katkıda bulunabilirsin.
- **Ücretli satış, abonelik, reklam destekli dağıtım ve her türlü ticari kullanım kesinlikle yasaktır.**
