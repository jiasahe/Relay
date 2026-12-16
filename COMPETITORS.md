# Competitors and prior work

Time-boxed desk research done on 16 Dec 2026 with web search. Most of these sources are vendors' own pages, so their claims are self-reported. I did not use or test any of these products. Where something could not be found, this document says so instead of guessing.

## Summary: what Relay does *not* do first

Relay is **not** the first platform to do any of these. Each is already supported somewhere:

| Function | Already supported by (per sources below) |
|---|---|
| Listing free items for neighbours | Buy Nothing, Freecycle, Trash Nothing, OLIO, Nextdoor For Sale & Free |
| AI help writing a listing from photos | Nextdoor (GenAI assistant on For Sale & Free, 2024) |
| Surplus food redistribution with volunteers | OLIO |
| Corporate surplus goods → nonprofits, at catalog/pallet scale | Good360 (90,000+ members, self-reported) |
| Automating donation-to-nonprofit matching with AI | Good360 (Salesforce Agentforce case study) |
| Closed-loop referrals between agencies, with outcome tracking | Unite Us, NCCARE360, Findhelp |
| Posting a specific need for sponsors, with impact reports | HelpLink |
| Nonprofit logistics support | The Supply Chain Project (per Networked/Idealist listings) |
| Fair, travel-aware food allocation (research) | Mertzanidis, Psomas & Verma, EC '24; Sharmile et al. (food bank network flow) |
| Hackathon donation matchers with AI categorisation | NeedLink, Hand2Hand, Community Share Hub, Donor3 (Devpost) |

## What Relay combines

This is a claim about Relay's combination of features, not about any single one. In the products we found, we saw no single tool that, **for a whole goal** ("get two kids ready for school"), does all of the following at once:

1. Splits one plain-language request (English or Spanish) into several linked needs, including dependencies (slides are only useful with microscopes).
2. Draws on several donors **and** volunteer drivers together.
3. Allocates scarce items across competing requests with an inspectable fairness policy. That policy is compared live against first-come-first-served and nearest-match, on the same data.
4. Keeps agreed handoffs when something changes, and shows what changed.
5. Tests "what one extra resource would unlock the most" by re-running the allocator.

This conclusion is limited by the time-box. Several enterprise products (Unite Us, Findhelp, Good360's internal tooling) are not publicly documented in enough detail to rule this out. **Do not tell judges "nobody does this".** Say "we didn't find this combination in the tools we reviewed."

## Notes per product

### Good360
- A nonprofit, operating since 1983 as Gifts In Kind International, that routes retail and manufacturer surplus to member nonprofits.
- Members order by carton or pallet from a catalog. In "managed programs" they get notified about pickups and must take the whole donation, arranging transport themselves within about 3–5 business days. They must keep distribution records.
- Amazon FBA Donations routes some inventory through Good360.
- Salesforce describes Good360 using Agentforce to automate donation matching.
- **Relevant to Relay:** the scale and the corporate supply. Its model is organisation-to-organisation and leaves transport to the recipient. Relay targets household-scale goals and includes volunteer transport. Good360 is far larger and real; Relay is a prototype.
- Sources: https://good360.org/get-donations · https://help.good360.org/2837/kb/article/132070 · https://www.salesforce.com/customer-stories/good360/

### Findhelp, Unite Us, NCCARE360 (social-care referral)
- **Findhelp** (formerly Aunt Bertha): a resource directory, referral manager and screening tool, used by Medicaid managed-care organisations in Texas (per CHCS).
- **Unite Us:** closed-loop electronic referrals inside a partner network, social-needs screening, and outcome tracking when a case closes. It claims HIPAA and HITRUST compliance.
- **NCCARE360:** North Carolina's statewide platform, built by Unite Us with NCDHHS, United Way and FHLI. It is a "no wrong door" approach that closes the loop on referrals, and is free to participating organisations.
- **Relevant to Relay:** these route *people to services*. Relay routes *goods, services and drives to a goal*. They are far ahead on privacy compliance, screening and case management, and Relay has none of that. A real deployment would likely integrate with one of them rather than compete.
- Sources: https://uniteus.com/platform · https://www.ncdhhs.gov/about/department-initiatives/healthy-opportunities/nccare360 · https://www.chcs.org/resource/adopting-a-community-resource-and-referral-platform-considerations-for-texas-medicaid-stakeholders/ · https://sirenetwork.ucsf.edu/sites/default/files/2026-08/Community_Resource_Referral_Platforms_Guide_.pdf

### Buy Nothing, Freecycle, Trash Nothing, OLIO, Nextdoor (peer gifting)
- **Buy Nothing:** hyperlocal gifting with a free app, ads and an optional paid membership.
- **Freecycle:** local gifting groups. Trash Nothing is a separate app that aggregates several networks, but not Freecycle.org posts.
- **OLIO:** surplus food from shops and cafés, rescued by volunteers, plus household items. Reviews complain about paywalled features and sparse listings in some areas.
- **Nextdoor For Sale & Free / Free Finds (2021):** free items nearby. It reported 20–34% of items listed as free (company figures, 2022–2023). Since 2024 a GenAI assistant drafts listings from photos.
- **Relevant to Relay:** these have real users and network effects that Relay lacks completely. They work one item at a time, first-come. Relay's differences are goal-level planning, multi-party chains, fairness and replanning. Its listing assistant is **not** novel; Nextdoor already does AI listing help.
- Sources: https://apps.apple.com/us/app/olio/id1008237086 · https://www.bestmoney.com/financial-advisor/learn-more/free-stuff-apps · https://about.nextdoor.com/press-releases/nextdoors-genai-assistant-expands-to-for-sale-free-listings · https://blog.nextdoor.com/2021/06/03/introducing-free-finds-a-new-experience-to-find-free-items-nearby

### HelpLink
- A platform where organisations (often churches) post specific community needs, such as a bill or a repair, for sponsors to fund, with QR codes and impact reports. The vendor says HelpLink fulfils fully funded needs.
- **Relevant to Relay:** HelpLink is money-first. Relay deliberately processes no payments and moves goods, services and volunteer time.
- Source: https://vendordirectory.shrm.org/company/931260/products/246317/helplink-platform-for-non-profits

### The Supply Chain Project
- Listed as connecting nonprofits with logistics providers and in-kind gifts. We could not find a clear public description of a goods-matching product.
- Sources: https://www.networked.co/the-supply-chain-project · https://www.idealist.org/en/nonprofit/66bb795c8f7d40fab0e678a3056c94ec-the-supply-chain-project-encinitas

### ImpactMatrix and UpGive (not found)
- **ImpactMatrix:** no product by this name was found. The closest match is *ImpactMatters*, which rated nonprofits on cost-effectiveness for donors, a different problem.
- **UpGive:** no results found.
- If the brief meant specific products, the names need checking. Nothing is claimed about them here.

### Academic work
- **Mertzanidis, Psomas & Verma, "Automating Food Drop: The Power of Two Choices for Dynamic and Fair Food Allocation"** (EC '24, arXiv:2406.06363). Online matching of donations to food banks, balancing driver travel against an approximate envy-freeness fairness notion. Unlike Relay's batch solve, this is *online* (irrevocable on arrival). It is a better fit if Relay ever matches instantly, and a good thing for judges to know we're aware of. https://arxiv.org/abs/2406.06363
- **Sharmile et al.:** network-flow and MIP models for fair allocation of donations in a U.S. food bank, trading undistributed food against cost with an equity deviation cap. This is the closest relative of Relay's min-cost-flow-with-fairness design, and it is real, tested work with a partner food bank, which Relay is not. https://par.nsf.gov/biblio/10529205
- **"The Allocation of Food to Food Banks"** (Journal of Political Economy, Prendergast): Feeding America's internal market mechanism. https://www.journals.uchicago.edu/doi/10.1086/720332

### Devpost / hackathon projects
- **NeedLink:** an AI community resource platform with photo-based item recognition and a donor-matching agent. Its page lists some features as roadmap items.
- **Hand2Hand:** location- and need-based automatic matching, with AI categorisation.
- **Community Share Hub:** peer-to-peer give/request matching by description and location.
- **Donor3:** AI intent parsing to verified organisations.
- **AidLink AI:** a map of humanitarian resources.
- **Relevant to Relay:** judges will have seen "AI matches donations". Relay must lead with what these don't show: multi-party plans, fairness against baselines, replanning, and an honest evaluation. Relay's matching is deliberately constraint-first rather than embedding similarity.
- Sources: https://devpost.com/software/needlink · https://devpost.com/software/hand2hand-i5o14j · https://devpost.com/software/community-share-hub · https://devpost.com/software/donor3 · https://devpost.com/software/aidlink-ai

## Honest positioning for judges

> Peer gifting apps move one item to one person. Referral platforms send a person to an agency. Relay plans the whole goal: which items, from which donors, carried by which volunteer, and who gets the scarce ones when there aren't enough. It shows its reasoning and compares itself with simpler methods on the same data, including where it does worse.
