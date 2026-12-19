# Eval results

Mode: **rules-only (no LLM)**  
Run date: 2026-12-19  
Labels: 54 risky paragraphs over 6 real ToS texts (single labeler: AI, not a lawyer).

| Document | Lang | Chars | Labels | Caught | Missed | Findings | Correct | False alarms (valid / false / unreviewed) | Score |
|---|---|---:|---:|---:|---:|---:|---:|---|---:|
| slack-en | en | 13196 | 4 | 3 | 1 | 6 | 4 | 2 (0 / 2 / 0) | 21 (Düşük) |
| netflix-en | en | 22182 | 8 | 8 | 0 | 12 | 11 | 1 (1 / 0 / 0) | 100 (Çok yüksek) |
| dropbox-en | en | 25351 | 13 | 9 | 4 | 14 | 10 | 4 (3 / 1 / 0) | 86 (Çok yüksek) |
| netflix-tr | tr | 24426 | 8 | 8 | 0 | 12 | 10 | 2 (2 / 0 / 0) | 100 (Çok yüksek) |
| spotify-tr | tr | 45733 | 14 | 10 | 4 | 17 | 12 | 5 (1 / 4 / 0) | 100 (Çok yüksek) |
| google-en | en | 29914 | 7 | 3 | 4 | 5 | 3 | 2 (1 / 1 / 0) | 39 (Orta) |
| **Total** | | | **54** | **41** | **13** | **66** | **50** | **16 (8 / 8 / 0)** | |

- **Recall** (caught / labelled): **76%**
- **Strict precision** (findings matching a label / all findings): **76%**
- **Reviewed precision** (correct + arguably-valid unlabeled, over all findings): **88%**; true false-alarm rate: **12%**

**Held-out document(s)** (never seen while tuning the rules; marked heldOut in corpus.json): recall 43% (3/7), strict precision 60% (3/5).

## Per category

| Category | Labels | Caught | Recall | Findings | Correct | Strict precision |
|---|---:|---:|---:|---:|---:|---:|
| account_termination_at_will | 2 | 1 | 50% | 2 | 1 | 50% |
| arbitration_class_waiver | 8 | 5 | 63% | 9 | 6 | 67% |
| auto_renewal | 4 | 4 | 100% | 8 | 6 | 75% |
| broad_content_license | 5 | 3 | 60% | 5 | 3 | 60% |
| hard_to_cancel | 0 | 0 | n/a | 1 | 0 | 0% |
| jurisdiction_foreign | 5 | 5 | 100% | 11 | 6 | 55% |
| liability_limitation | 13 | 9 | 69% | 14 | 13 | 93% |
| no_refund | 5 | 5 | 100% | 5 | 5 | 100% |
| price_change | 4 | 4 | 100% | 4 | 4 | 100% |
| tracking_profiling | 1 | 0 | 0% | 0 | 0 | n/a |
| unilateral_change | 7 | 5 | 71% | 7 | 6 | 86% |

## Missed clauses (labelled, not caught)

- **slack-en** · liability_limitation · "Slack is a workplace tool intended for use by businesses"
- **dropbox-en** · account_termination_at_will · "We won’t provide notice or an opportunity to export Your Stuff"
- **dropbox-en** · liability_limitation · "IF YOU USE THE SERVICES FOR ANY COMMERCIAL, BUSINESS"
- **dropbox-en** · arbitration_class_waiver · "NO CLASS OR REPRESENTATIVE ACTIONS."
- **dropbox-en** · unilateral_change · "If you don’t agree to the updates we make"
- **spotify-tr** · unilateral_change · "Bu Şartlar'da (buraya referans olarak dahil edilen diğer Spotify"
- **spotify-tr** · liability_limitation · "Spotify, yetkilileri, hissedarları, çalışanları, temsilcileri"
- **spotify-tr** · arbitration_class_waiver · "GEÇERLİ KANUNLARIN İZİN VERDİĞİ DURUMLARDA SİZ VE SPOTIFY"
- **spotify-tr** · arbitration_class_waiver · "Siz ve Spotify, bu Sözleşmeler ile veya Hizmet'in bir kullanıcısı olarak"
- **google-en** · broad_content_license · "This license is:worldwide, which means it’s valid anywhere in the world"
- **google-en** · broad_content_license · "using content you’ve shared publicly to promote the services."
- **google-en** · tracking_profiling · "to customize our services for you, such as providing recommendations and personalized sear"
- **google-en** · liability_limitation · "Except as stated in the For all users section above, Google won’t be responsible for the f"

## False alarms (finding without a matching label)

- **slack-en** · jurisdiction_foreign · _false_ (exclusive jurisdiction, but no foreign country named) · "The courts located in the applicable venue of the Contract will have exclusive jurisdiction to adjudicate any dispute arising out of or rela"
- **slack-en** · jurisdiction_foreign · _false_ (generic exclusive-jurisdiction sentence, nothing foreign) · "Each party hereby consents and submits to the exclusive jurisdiction of such courts."
- **netflix-en** · auto_renewal · _arguably-valid_ (mentions auto-renew via a third-party billing route) · "ption, you may need to do so through such third party, for example by visiting your account with the applicable third party and turning off "
- **dropbox-en** · arbitration_class_waiver · _arguably-valid_ (paragraph refers to the mandatory arbitration provisions) · "relating to these Terms or the Services will be brought in the federal or state courts of San Francisco County, California, subject to the m"
- **dropbox-en** · liability_limitation · _arguably-valid_ (part of the liability exclusion list, a real limitation) · "ANY INDIRECT, SPECIAL, INCIDENTAL, PUNITIVE, EXEMPLARY, OR CONSEQUENTIAL DAMAGES, OR"
- **dropbox-en** · unilateral_change · _arguably-valid_ (start of the clause that lets Dropbox change the terms) · "We may revise these Terms to better reflect:"
- **dropbox-en** · jurisdiction_foreign · _false_ (describes a small-claims exception, not a restriction) · "Either you or Dropbox may assert claims, if they qualify, in small claims court in San Francisco (CA) or any United States county where you "
- **netflix-tr** · auto_renewal · _arguably-valid_ (mentions auto-renew via a third-party billing route) · "l etmek istiyorsanız bu işlemi söz konusu üçüncü taraf aracılığıyla yapmanız, örneğin; söz konusu üçüncü taraf nezdindeki hesabınıza erişip "
- **netflix-tr** · account_termination_at_will · _arguably-valid_ (Netflix may revoke an offer and put the account on hold at its discretion) · "ri tamamen Netflix'in takdirine bağlı olarak belirlenir ve kriterlere uymadığınızın saptanması hâlinde bir Teklifi iptal etme ve hesabınızı "
- **spotify-tr** · arbitration_class_waiver · _false_ (section heading only; the actual clause is another paragraph) · "Kanun Seçimi, Zorunlu Tahkim ve Yargı Yeri"
- **spotify-tr** · arbitration_class_waiver · _false_ (section heading only; the actual clause is another paragraph) · "6.2 TOPLU DAVA FERAGATİ"
- **spotify-tr** · hard_to_cancel · _false_ (license grant paragraph; 'iptal'/'önce' matched by accident) · "tirmek, türev eserlerini oluşturmak ve dağıtmak üzere münhasır olmayan, devredilebilir, alt lisansı verilebilir, telifsiz, tamamen ödenmiş, "
- **spotify-tr** · jurisdiction_foreign · _false_ (section heading only) · "6.1 Geçerli Kanun / Yargı Yetkisi"
- **spotify-tr** · jurisdiction_foreign · _arguably-valid_ (user agrees to exclusive jurisdiction of foreign courts) · "Madde'de açıklanan münhasır yargı yetkisi ve yargı yerine tabi olacağını ve herhangi bir zamanda dava açmanızın engellenmeyeceğini kabul ede"
- **google-en** · broad_content_license · _arguably-valid_ (part of the license the user grants to Google) · "royalty-free, which means there are no monetary fees for this license"
- **google-en** · broad_content_license · _false_ (this is the license Google gives the USER for its software) · "royalty-free, which means there are no monetary fees for this license"
