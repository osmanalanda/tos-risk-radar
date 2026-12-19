# Eval results

Mode: **rules-only (no LLM)**  
Run date: 2026-12-19  
Labels: 47 risky paragraphs over 5 real ToS texts (single labeler: AI, not a lawyer).

| Document | Lang | Chars | Labels | Caught | Missed | Findings | Correct | False alarms (valid / false / unreviewed) | Score |
|---|---|---:|---:|---:|---:|---:|---:|---|---:|
| slack-en | en | 13196 | 4 | 1 | 3 | 1 | 1 | 0 (0 / 0 / 0) | 8 (Düşük) |
| netflix-en | en | 22182 | 8 | 4 | 4 | 5 | 4 | 1 (0 / 0 / 1) | 68 (Yüksek) |
| dropbox-en | en | 25351 | 13 | 1 | 12 | 2 | 1 | 1 (0 / 0 / 1) | 18 (Düşük) |
| netflix-tr | tr | 24426 | 8 | 2 | 6 | 3 | 2 | 1 (0 / 0 / 1) | 60 (Yüksek) |
| spotify-tr | tr | 45733 | 14 | 1 | 13 | 4 | 1 | 3 (0 / 0 / 3) | 42 (Orta) |
| **Total** | | | **47** | **9** | **38** | **15** | **9** | **6 (0 / 0 / 6)** | |

- **Recall** (caught / labelled): **19%**
- **Strict precision** (findings matching a label / all findings): **60%**
- 6 false alarms are not yet reviewed (see eval/fp-review.json)

## Per category

| Category | Labels | Caught | Recall | Findings | Correct | Strict precision |
|---|---:|---:|---:|---:|---:|---:|
| account_termination_at_will | 2 | 0 | 0% | 0 | 0 | n/a |
| arbitration_class_waiver | 8 | 2 | 25% | 4 | 2 | 50% |
| auto_renewal | 4 | 0 | 0% | 2 | 0 | 0% |
| broad_content_license | 3 | 1 | 33% | 1 | 1 | 100% |
| hard_to_cancel | 0 | 0 | n/a | 1 | 0 | 0% |
| jurisdiction_foreign | 4 | 1 | 25% | 2 | 1 | 50% |
| liability_limitation | 11 | 2 | 18% | 2 | 2 | 100% |
| no_refund | 5 | 2 | 40% | 2 | 2 | 100% |
| price_change | 4 | 1 | 25% | 1 | 1 | 100% |
| unilateral_change | 6 | 0 | 0% | 0 | 0 | n/a |

## Missed clauses (labelled, not caught)

- **slack-en** · liability_limitation · "AS BETWEEN US AND CUSTOMER, YOU AGREE THAT IT IS SOLELY"
- **slack-en** · liability_limitation · "Slack is a workplace tool intended for use by businesses"
- **slack-en** · unilateral_change · "As our business evolves, we may change these User Terms"
- **netflix-en** · auto_renewal · "2.1. Billing Cycle and Payment Terms."
- **netflix-en** · liability_limitation · "5. Warranties and Limitations on Liability."
- **netflix-en** · broad_content_license · "7.3. Feedback."
- **netflix-en** · unilateral_change · "7.6. Changes to these Terms and Assignment."
- **dropbox-en** · auto_renewal · "Billing. You can increase your storage space"
- **dropbox-en** · no_refund · "Cancellation. You may cancel your Paid Account at any time."
- **dropbox-en** · price_change · "Changes. We may change the fees in effect on renewal"
- **dropbox-en** · account_termination_at_will · "We won’t provide notice or an opportunity to export Your Stuff"
- **dropbox-en** · liability_limitation · "We strive to provide great Services, but there are certain"
- **dropbox-en** · liability_limitation · "OTHER THAN FOR THE TYPES OF LIABILITY WE CANNOT LIMIT"
- **dropbox-en** · liability_limitation · "IF YOU USE THE SERVICES FOR ANY COMMERCIAL, BUSINESS"
- **dropbox-en** · jurisdiction_foreign · "Judicial Forum for Disputes. You and Dropbox agree"
- **dropbox-en** · arbitration_class_waiver · "We Both Agree to Arbitrate."
- **dropbox-en** · arbitration_class_waiver · "NO CLASS OR REPRESENTATIVE ACTIONS."
- **dropbox-en** · arbitration_class_waiver · "IF YOU’RE A U.S. RESIDENT, YOU ALSO AGREE TO THE FOLLOWING"
- **dropbox-en** · unilateral_change · "If you don’t agree to the updates we make"
- **netflix-tr** · auto_renewal · "2.1. Faturalama Dönemi ve Ödeme Koşulları."
- **netflix-tr** · no_refund · "2.6. İptal."
- **netflix-tr** · price_change · "2.7. Ücret Değişiklikleri ve Abonelik Planı."
- **netflix-tr** · liability_limitation · "5. Garantiler ve Sorumluluğun Sınırlandırılması."
- **netflix-tr** · jurisdiction_foreign · "7.1. Geçerli Hukuk."
- **netflix-tr** · unilateral_change · "7.6. Bu Koşullarda Yapılacak Değişiklikler ve Hakların Devri."
- **spotify-tr** · price_change · "Spotify; düzenli abonelik ücretleri, Ön Ödeme Dönemi"
- **spotify-tr** · auto_renewal · "Aksi belirtilmedikçe (örneğin, Ön Ödemeli Süre için kaydolduysanız)"
- **spotify-tr** · account_termination_at_will · "Bu Şartlar kapsamında sahip olduğumuz diğer haklara ilaveten"
- **spotify-tr** · unilateral_change · "Hizmetler'i sürekli geliştirmeyi ve iyileştirmeyi amaçlıyoruz"
- **spotify-tr** · unilateral_change · "Bu Şartlar'da (buraya referans olarak dahil edilen diğer Spotify"
- **spotify-tr** · broad_content_license · "Hizmette yayınladığınızda Kullanıcı İçeriği'nin mülkiyetini"
- **spotify-tr** · liability_limitation · "Spotify Hizmeti'nde yaşadığınız herhangi bir sorunda ya da"
- **spotify-tr** · liability_limitation · "Spotify, yetkilileri, hissedarları, çalışanları, temsilcileri"
- **spotify-tr** · jurisdiction_foreign · "Ayrıca, Sözleşmeler ile (ve bunlar nedeniyle ya da bunlarla"
- **spotify-tr** · arbitration_class_waiver · "GEÇERLİ KANUNLARIN İZİN VERDİĞİ DURUMLARDA SİZ VE SPOTIFY"
- **spotify-tr** · arbitration_class_waiver · "Bu 6.3. maddenin yürütülebilir olduğu bir yargı bölgesinde"
- **spotify-tr** · arbitration_class_waiver · "Siz ve Spotify, bu Sözleşmeler ile veya Hizmet'in bir kullanıcısı olarak"
- **spotify-tr** · no_refund · "Spotify, resmi makamların ve diğer üçüncü tarafların eylemlerinden"

## False alarms (finding without a matching label)

- **netflix-en** · auto_renewal · _unreviewed_ · "ption, you may need to do so through such third party, for example by visiting your account with the applicable third party and turning off "
- **dropbox-en** · jurisdiction_foreign · _unreviewed_ · "If the agreement to arbitrate is found not to apply to you or your claim, you agree to the exclusive jurisdiction of the state and federal c"
- **netflix-tr** · auto_renewal · _unreviewed_ · "l etmek istiyorsanız bu işlemi söz konusu üçüncü taraf aracılığıyla yapmanız, örneğin; söz konusu üçüncü taraf nezdindeki hesabınıza erişip "
- **spotify-tr** · arbitration_class_waiver · _unreviewed_ · "6.2 TOPLU DAVA FERAGATİ"
- **spotify-tr** · arbitration_class_waiver · _unreviewed_ · "Madde'deki toplu dava feragatinin tahkimde yürütülemez olduğu ya da bu 6.3."
- **spotify-tr** · hard_to_cancel · _unreviewed_ · "tirmek, türev eserlerini oluşturmak ve dağıtmak üzere münhasır olmayan, devredilebilir, alt lisansı verilebilir, telifsiz, tamamen ödenmiş, "
