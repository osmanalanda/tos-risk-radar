/**
 * Deterministic, LLM-free risk detector (English + Turkish).
 * Works on a folded copy of the text (lowercase ASCII, Turkish letters folded 1:1),
 * so patterns are written in plain lowercase ASCII and offsets match the original.
 * Role in the system: (1) works without any API key, (2) safety floor when the LLM
 * is compromised or silent, (3) second opinion that marks LLM findings as "confirmed".
 */
(function (root) {
  "use strict";
  // In Node, load text.js explicitly; in the extension it was loaded earlier and sits on root.TRR.
  const T = typeof require !== "undefined" ? require("./text.js") : root.TRR;

  /** One rule = category + severity + patterns that fire + optional negation that cancels. */
  const R = (category, severity, patterns, negate) => ({ category, severity, patterns, negate: negate || null });

  const NOT_SELL = /\b(do not|don't|never|does not|will not|won't|not)\b[^.]{0,25}\bsell|satm[ai]yoruz|satmaz|satmayaca|satilmaz/;
  const NOT_SHARE = /\b(do not|don't|never|does not|will not|won't)\b[^.]{0,25}\bshare|paylasmiyoruz|paylasmaz|paylasilmaz/;

  const RULES = [
    R("data_selling", "high", [
      /\bsell(s|ing)?\b[^.]{0,60}\b(personal|your|user)\b[^.]{0,40}\b(data|information)\b/,
      /\bsale of (your )?(personal )?(data|information)\b/,
      /kisisel veri\w*[^.]{0,60}\bsat(abilir|ilabilir|ar|iyoruz)/,
    ], NOT_SELL),
    R("data_sharing_third_parties", "medium", [
      /\bshare\b[^.]{0,90}\b(third[- ]part(y|ies)|partners|affiliates|advertisers|service providers|business partners)\b/,
      /(ucuncu|3\.)\s*(taraf|kisi)\w*[^.]{0,90}paylas/,
      /paylas\w*[^.]{0,90}(ucuncu taraf|is ortag|is ortak|reklam veren|grup sirket)/,
    ], NOT_SHARE),
    R("auto_renewal", "high", [
      /\b(automatically|auto)[- ]?(renew|bill|charge)/,
      /\brenew\w*[^.]{0,50}\bautomatic/,
      /\brecurring (billing|charge|payment|subscription|fee)/,
      /\bon each (periodic )?renewal\b/,
      /\bsubscription\b[^.]{0,40}\b(will )?continues? until (it is )?(terminated|cancel)/,
      /\bunless you cancel\b[^.]{0,120}\b(charge|bill)/,
      /otomatik\w*(\s+olarak)?\s+(yenile|uzat|tahsil|faturalan)/,
      /otomatik\s+(yenilen|uzay|odeme)/,
      /(iptal edilene|sonlandirilincaya)\s+kadar\s+(suresiz\s+olarak\s+)?devam/,
      /(tekrar|yeniden)\s+faturalandirilirsiniz/,
    ]),
    R("hard_to_cancel", "medium", [
      /\bcancel\w*[^.]{0,90}\b(at least|prior to|before|no later than)\b[^.]{0,40}\b(\d+|thirty|seven|fourteen)[- ]*(day|hour)/,
      /\b(cannot|can't|unable to)\s+cancel\b/,
      /iptal\w*[^.]{0,90}(en az|once|evvel)[^.]{0,40}\d+\s*(gun|saat)/,
      /iptal\s+edilemez/,
    ]),
    R("no_refund", "high", [
      /\bnon[- ]?refundable\b/,
      /\bno refunds?\b/,
      /\b(will|does|do)\s+not\s+(provide|offer|issue|give)?\s*(any\s+)?(refunds?|credits?)\b/,
      /\brefunds? (are|is|will be) (only )?(issued|given|provided|available)\b[^.]{0,30}\b(required|if|when)/,
      /\bnot\s+(be\s+)?refund(ed|able)\b/,
      /iade\s+(edilmez|yapilmaz|kabul edilmez|talep edilemez|yukumlulugu)/,
      /iade(si)?\s+yoktur/,
      /ucret\s+iadesi\s+(yapilmaz|yoktur|talep edilemez)/,
    ]),
    R("arbitration_class_waiver", "high", [
      /\bbinding arbitration\b/,
      /\b(mandatory|individual) arbitration\b/,
      /\bagree to arbitrate\b/,
      /\bresolved (exclusively )?(through|by|in) (final and )?binding arbitration/,
      /\bclass[- ]action\b[^.]{0,60}\b(waiver|waive|may not|cannot|no right)/,
      /\b(no|not as a)\s+(class|plaintiff)\b[^.]{0,40}\b(representative|class member|action|actions)/,
      /\bwaive\w*[^.]{0,60}\b(class action|class proceeding|jury trial|right to a jury)/,
      /\bwaive\w*[^.]{0,40}\bright\w*[^.]{0,40}\bjury\b/,
      /\bonly\b[^.]{0,40}\bindividual (capacity|basis)/,
      /tahkim\s+(yoluyla|usul|kurul|sart)/,
      /zorunlu\s+tahkim/,
      /toplu\s+(ya da |veya )?(temsil\w*\s+)?dava\w*[^.]{0,60}(vazgec|feragat|hakki yok|bulunamayacag)/,
      /toplu\s+dava\s+feragat/,
    ]),
    R("unilateral_change", "medium", [
      /\b(modify|change|update|amend|revise)\b[^.]{0,80}\b(terms|agreement|policy|these)\b[^.]{0,80}\b(at any time|without (prior )?notice|sole discretion)/,
      /\breserve[s]? the right to (modify|change|update|amend|revise)\b[^.]{0,60}\b(terms|agreement|policy|service)/,
      /\b(we|company)\b[^.]{0,30}\b(may|can|from time to time)\b[^.]{0,30}\b(change|modify|update|amend|revise)\b[^.]{0,30}\b(these|the|this)?\s*(user )?(terms|agreement|policies|policy)\b/,
      /\bif you (do not|don't) agree to the (updates|changes|revised)/,
      /\b(continued|your) use\b[^.]{0,80}\b(constitutes?|means|will constitute)\b[^.]{0,30}\bacceptance/,
      /(sartlar|kosullar)\w*[^.]{0,80}(degistirme|guncelleme)\s+hakk/,
      /(degistir|guncelle)\w*[^.]{0,60}hakkin\w*\s+sakli/,
      /(onceden bildirim(siz|sizin)|tek tarafli)[^.]{0,60}(degistir|guncelle)/,
      /(sartlar|kosullar)\w*[^.]{0,40}(zaman zaman|istedigimiz zaman)[^.]{0,30}degistirebil/,
      /degistirebilir[^.]{0,40}(askiya al|durdur|sonlandir)/,
      /degisiklik\w*[^.]{0,80}(kabul etmis|kabul edilmis)\s+sayilirsiniz/,
      /(degisiklik\w*|guncelleme\w*)\s+kabul\s+etmek\s+istemiyorsaniz/,
    ]),
    R("broad_content_license", "high", [
      /\b(perpetual|irrevocable|worldwide|royalty[- ]free|sublicens(able|e)|transferable)\b[^.]{0,120}\blicen[sc]e\b/,
      /\blicen[sc]e\b[^.]{0,120}\b(perpetual|irrevocable|royalty[- ]free|sublicens)/,
      /\b(worldwide|in perpetuity)\b[^.]{0,80}\b(without|no)\b[^.]{0,30}\b(compensation|payment|charge|credit)/,
      /\bfree to use any\b[^.]{0,60}\b(comments|feedback|ideas|suggestions)/,
      /(suresiz|geri alinamaz|dunya\s+(capinda|genelinde)|telif\s+ucreti\s+odemeksizin)[^.]{0,120}(lisans|kullan|cogalt)/,
      /lisans\w*[^.]{0,120}(suresiz|geri alinamaz|alt lisans)/,
      /(devredilebilir|alt lisans\w*|telifsiz)[^.]{0,80}(lisans|hak)/,
    ]),
    R("liability_limitation", "medium", [
      /\b(in no event|under no circumstances|to the (fullest|maximum) extent (permitted|allowed))\b[^.]{0,140}\b(liab|damages)/,
      /\bwill not be liable\b[^.]{0,100}\b(indirect|incidental|consequential|damages|loss)/,
      /\b(total|aggregate|maximum) (aggregate )?liability\b[^.]{0,80}\b(exceed|limited to|shall not|is)/,
      /\bliability\b[^.]{0,60}\$\s?\d+/,
      /\b(indirect|special|incidental|consequential|punitive|exemplary)\b[^.]{0,60}\bdamages\b/,
      /\bas[- ]is\b/,
      /\bwithout warranty\b/,
      /sorumlu\s+tutulamaz/,
      /sorumluluk\s+kabul\s+etmez/,
      /dolayli\s+zarar/,
      /oldugu gibi/,
      /hicbir durumda[^.]{0,80}sorumlu/,
      /tek ve munhasir cozum/,
      /(zarar\w*|hasar\w*)[^.]{0,40}feragat\s+etmis\s+sayilirsiniz/,
    ]),
    R("account_termination_at_will", "medium", [
      /\b(terminate|suspend|disable|deactivate|restrict)\b[^.]{0,90}\b(at any time|for any reason|in (its|our) sole discretion|without (prior )?notice)/,
      /\b(won't|will not|without)\b[^.]{0,30}\bnotice\b[^.]{0,100}\b(terminat|suspen)/,
      /(hesab|uyelik)\w*[^.]{0,90}(askiya al|sonlandir|kapat|iptal et)\w*[^.]{0,80}(bildirim(siz|sizin)|herhangi bir (sebep|neden)|tek tarafli|dilediginde)/,
      /herhangi bir zamanda[^.]{0,60}(sonlandir|askiya al|feshet)/,
      /(sonlandirma|askiya alma|feshetme)\s+hakk\w*\s+sakli/,
    ]),
    R("tracking_profiling", "medium", [
      /\b(track|monitor|profil(e|ing)|cookies?|device identifiers?|advertising id|fingerprint\w*)\b[^.]{0,90}\b(advertis|behaviou?r|interests?|across|marketing)/,
      /\bpersonali[sz]ed (ads|advertising|advertisements)\b/,
      /(cerez|profilleme|davranis)\w*[^.]{0,90}(reklam|pazarlama|analiz)/,
      /kisisellestirilmis\s+reklam/,
    ]),
    R("data_retention_indefinite", "medium", [
      /\b(retain|keep|store|preserve)\w*\b[^.]{0,70}\b(indefinitely|as long as (necessary|we deem|we need)|for as long as)/,
      /(suresiz|sure siniri olmaksizin)[^.]{0,50}(sakla|muhafaza|tut)/,
      /(sakla|muhafaza)\w*[^.]{0,70}(suresiz|sure siniri olmaksizin)/,
    ]),
    R("price_change", "medium", [
      /\b(change|increase|adjust|modify|raise)\b[^.]{0,40}\b(price|prices|fees?|pricing)\b[^.]{0,90}\b(at any time|without (prior )?notice|sole discretion|from time to time)/,
      /\bwe may (change|increase|adjust|modify|raise)\b[^.]{0,40}\b(fees?|prices?|pricing)\b/,
      /(fiyat|ucret)\w*[^.]{0,60}(degistir|artir)\w*[^.]{0,60}(hakkin|onceden bildirim)/,
      /(fiyat|ucret)\w*[^.]{0,60}(zaman zaman|istedigimiz zaman)[^.]{0,40}degis(tir|iklik)/,
      /(zaman zaman|istedigimiz zaman)[^.]{0,60}(fiyat|ucret)\w*[^.]{0,40}degis/,
    ]),
    R("jurisdiction_foreign", "low", [
      /\b(governed by|governing law|jurisdiction)\b[^.]{0,100}\b(laws? of|courts? (of|in|located))\b[^.]{0,80}\b(california|delaware|new york|ireland|england|singapore|netherlands|luxembourg|texas|washington|united states|u\.s\.)/,
      /\bcourts? (of|in|located in)\b[^.]{0,60}\b(california|delaware|new york|ireland|england|singapore|netherlands|luxembourg|texas|washington|united states)/,
      /\bexclusive jurisdiction\b/,
      /(yetkili|uygulanacak hukuk)[^.]{0,80}(abd|kaliforniya|delaware|irlanda|londra|luksemburg|hollanda)/,
      /(hollanda|abd|amerika|kaliforniya|ingiltere|irlanda|luksemburg|singapur)\s*(kanun|hukuk|mahkeme)\w*[^.]{0,40}tabi/,
      /mahkeme\w*[^.]{0,60}munhasir\s+yargi/,
      /\byargi yetkisi/,
    ]),
  ];

  /** Turkish explanation per category (used by rule findings). */
  const EXPLAIN = {
    data_selling: "Metin, kişisel verinizin satılabileceğini söylüyor olabilir. Verinizin kimlere ve hangi amaçla gittiğini kontrol edin.",
    data_sharing_third_parties: "Verileriniz üçüncü taraflarla paylaşılabiliyor. Kimlerle paylaşıldığı ve kapatma seçeneği olup olmadığına bakın.",
    auto_renewal: "Abonelik kendiliğinden yenileniyor. İptal etmezseniz tekrar ücret alınabilir.",
    hard_to_cancel: "İptal için belirli bir süre veya koşul var. Sürenin kaçırılması ek ücrete yol açabilir.",
    no_refund: "Ödediğiniz ücretin iade edilmeyeceği belirtiliyor.",
    arbitration_class_waiver: "Uyuşmazlıklar mahkeme yerine tahkimle çözülüyor ve/veya toplu dava hakkından vazgeçiliyor olabilir.",
    unilateral_change: "Şirket şartları tek taraflı ve değişiklik bildirmeden güncelleyebilir.",
    broad_content_license: "Yüklediğiniz içerik için şirkete geniş, süresiz veya devredilebilir bir kullanım hakkı veriyor olabilirsiniz.",
    liability_limitation: "Şirket, doğabilecek zararlar için sorumluluğunu sınırlıyor veya reddediyor.",
    account_termination_at_will: "Hesabınız gerekçe göstermeden veya haber vermeden kapatılabilir.",
    tracking_profiling: "Davranışlarınız izlenip reklam ya da profilleme için kullanılabilir.",
    data_retention_indefinite: "Verileriniz süresiz veya şirketin belirlediği kadar saklanabilir.",
    price_change: "Fiyat veya ücretler önceden haber verilmeden değiştirilebilir.",
    jurisdiction_foreign: "Uyuşmazlıkta yabancı bir ülkenin hukuku veya mahkemesi geçerli olabilir. Yurt dışında dava açmak zor olabilir.",
    other: "Dikkat edilmesi gereken bir madde.",
  };

  const MAX_PER_CATEGORY = 3;
  const CONTEXT_BEFORE = 140;
  const CONTEXT_AFTER = 200;

  /**
   * Run all rules over the text.
   * @param {string} text visible page text
   * @returns {{category:string,severity:string,quote:string,start:number,end:number,explanation_tr:string,confidence:number,sources:string[]}[]}
   */
  function ruleFindings(text) {
    const folded = T.fold(text);
    const segs = T.segments(text);
    const perCategory = {};
    const out = [];
    for (const seg of segs) {
      const segFold = folded.slice(seg.start, seg.end);
      for (const rule of RULES) {
        if ((perCategory[rule.category] || 0) >= MAX_PER_CATEGORY) continue;
        let hit = null;
        for (const p of rule.patterns) {
          const m = p.exec(segFold);
          if (m) { hit = m; break; }
        }
        if (!hit) continue;
        if (rule.negate && rule.negate.test(segFold)) continue;
        // quote = a verbatim window around the match, kept inside the segment
        let qs = Math.max(seg.start, seg.start + hit.index - CONTEXT_BEFORE);
        let qe = Math.min(seg.end, seg.start + hit.index + hit[0].length + CONTEXT_AFTER);
        if (qe - qs < 20) { qs = seg.start; qe = Math.min(seg.end, seg.start + 400); }
        const quote = text.slice(qs, qe).trim();
        if (quote.length < 20) continue;
        out.push({ category: rule.category, severity: rule.severity, quote, start: qs, end: qe,
          explanation_tr: EXPLAIN[rule.category], confidence: 0.6, sources: ["rule"] });
        perCategory[rule.category] = (perCategory[rule.category] || 0) + 1;
      }
    }
    return out;
  }

  const api = { RULES, EXPLAIN, ruleFindings };
  root.TRR = Object.assign(root.TRR || {}, api);
  if (typeof module !== "undefined" && module.exports) module.exports = root.TRR;
})(typeof globalThis !== "undefined" ? globalThis : self);
