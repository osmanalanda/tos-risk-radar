# Plan: ToS Risk Radar (Chrome uzantısı)

Kullanıcı bir kullanım koşulları / gizlilik / abonelik sayfasını açar → uzantı metni yakalar →
yapılandırılmış Türkçe risk raporu üretir.

## Kararlar (kullanıcıyla netleşti)
- LLM anahtarı: **yok** → uzantı kullanıcının kendi anahtarını ayarlardan alır (Anthropic ve
  OpenAI uyumlu uç noktalar). Canlı LLM ölçümü yapılamaz; bu README'de açıkça yazılır.
- page-agent kullanılmaz: kendi içerik betiği (neden: ihtiyaç sadece metin yakalamak, 3. parti
  ajan eklemek saldırı yüzeyini büyütür).
- Ödev metninde bozuk kısımlar var; varsayımlar README'de yazılı.

## Mimari (tek yön veri akışı)
sayfa → içerik betiği (görünür/gizli metin ayrımı) → service worker:
 1. enjeksiyon tarayıcısı (deterministik)  2. kural tabanlı dedektör (EN+TR, LLM'siz)
 3. LLM (parça parça, JSON şema zorunlu)   4. deterministik doğrulama:
    şema kontrolü, alıntı orijinal metinde birebir geçmeli, yoksa madde GEÇERSİZ
 5. skor deterministik hesaplanır (LLM skor vermez)  6. rapor → panel (textContent ile)

## Güvenlik
- Sayfa metni "güvenilmeyen veri"; LLM'e sadece görünür metin gider
- Gizli metin (display:none, opacity 0, 0px font, ekran dışı) ayrı toplanır, enjeksiyon için taranır
- LLM "her şey güvenli" derse bile kural tabanlı taban skor çalışır
- UI'da kalıcı "Hukuki tavsiye değildir" ibaresi
- Anahtar yalnızca chrome.storage.local'da, sayfa betiğine hiç gitmez

## Teslimatlar
- Eval: ≥5 gerçek ToS, etiketler tek etiketleyici (AI), yakalanan/kaçırılan/yanlış alarm
- Prompt injection test paketi (sahte "ele geçirilmiş" LLM ile)
- Cypress demo videosu ≤90 sn: mutlu yol + belirsizlik anı (sahte LLM uydurma alıntı üretir, reddedilir)
- README: mimari + veri akışı + dürüst sınırlar

## Done
npm test yeşil, eval raporu üretilmiş, video kaydedilmiş, repo public.
