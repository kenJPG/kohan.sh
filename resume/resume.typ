// Kenneth Chen Ko Han, resume (self-contained, no external packages)
// Font: New Computer Modern (bundled with Typst). Paper: --input paper=a4 (default) or us-letter.

#set document(title: "Kenneth Chen Ko Han, Resume", author: "Kenneth Chen Ko Han")
#let paper = sys.inputs.at("paper", default: "a4")
// A4 is 18 mm taller than US Letter: spend that height on air, not on an empty band.
#let gap = if paper == "a4" { 0.70em } else { 0.62em }
#set page(paper: paper, margin: (x: 0.5in, y: 0.5in))
#set text(font: "New Computer Modern", size: if paper == "a4" { 8.8pt } else { 8.6pt }, lang: "en", ligatures: false, overhang: false)
#set par(justify: true, spacing: 0.65em, leading: if paper == "a4" { 0.72em } else { 0.6em })
#set list(marker: [•], indent: 0pt, body-indent: 0.5em)
#set block(spacing: 0.65em)
// Name, section headings and links use #26282b; body text and rules are pure black (matches the original).
#let ink = rgb("#26282b")
#show link: set text(fill: ink)
#show link: underline

// The phone number is a build input on purpose. The public PDF is compiled
// without --input phone, so it leaves the line out and never ships the real number;
// the real number only ever appears after the browser decrypts the contact blob
// at kohan.sh/generate. See scripts/encrypt-contact.mjs.
#let phone = sys.inputs.at("phone", default: none)

// ---------- helpers ----------
// En dash in date ranges, set in math mode to match the original NewCM Math glyph.
#let dash = $dash.en$

#let section(title, first: false) = {
  v(if first { 0.66em } else { gap })
  text(size: 1.2em, weight: "bold", fill: ink, smallcaps(title))
  v(-0.46em)
  line(length: 100%, stroke: 0.5pt)
  v(0.1em)
}

#let row(l, r) = block(width: 100%)[#l #h(1fr) #r]

// Work role, organisation and date share a line; all locations are Singapore.
// Education keeps its degree on a separate line for readability.
#let entry(head, date, sub, loc, body, italic-sub: false, stack: none, note: none) = {
  if italic-sub {
    row(strong(head), date)
    emph(sub)
  } else {
    // "Title @ Organisation" on one bold line, an optional plain context note,
    // then the skill-area stack line in italics.
    row([*#head #sym.at #sub* #if note != none [#note]], date)
    if stack != none { block(above: 0.35em, below: 0.45em, text(size: 0.95em, emph(stack))) }
  }
  body
  v(gap * 0.4)
}

// ---------- header ----------
#grid(
  columns: (auto, 1fr),
  align: (left + bottom, right + bottom),
  [
    #text(size: 20pt, weight: "bold", fill: ink, "Kenneth Chen Ko Han")
    #v(-0.6em)
    #text(size: 8pt, ("Singapore Citizen", "Available May to Aug 2027").join("  |  "))
  ],
  text(size: 8pt, {
    (phone, link("mailto:kenneth.chen1337@gmail.com")[kenneth.chen1337\@gmail.com]).filter(it => it != none).join("  |  ")
    linebreak()
    (
      link("https://kohan.sh")[kohan.sh],
      link("https://github.com/kenJPG")[github.com/kenJPG],
      link("https://linkedin.com/in/kenneth-chen-ko-han")[linkedin.com/in/kenneth-chen-ko-han],
    ).join("  |  ")
  }),
)

// ---------- education ----------
#section("Education", first: true)

// Three lines per school: name and dates, degree and GPA, then awards.
#let school(name, date, degree, gpa, awards, rank: none) = block(below: 1.05em)[
  #row(strong(name), date)
  #row(emph(degree), strong[#if rank != none [Ranked #rank #sym.dot.c ]GPA #gpa])
  #block(above: 0.55em)[#awards]
]

#school(
  "National University of Singapore",
  [Aug 2026 #dash Dec 2029 (expected)],
  [B.Comp. in Computer Science (NUS College)],
  "4.88/5.0",
  [NUS Merit Scholarship],
)
#school(
  "Singapore Polytechnic",
  [Apr 2021 #dash Apr 2024],
  [Diploma in Applied AI and Analytics],
  "4.0/4.0",
  rank: "1st of ~120",
  [Lee Kuan Yew Award for Mathematics & Science (top tech graduate), IMDA Gold Medal, SP Scholarship],
)

#block[*Competitive programming*: 8th of 100,000+ in TCS CodeVita S10 (2023, Grand Finalist); USACO Gold Division (2025)]

// ---------- work experience ----------
#section("Work Experience")

#entry("Co-founder and AI Lead", [2024 #dash 2026], "Resumify", "Singapore", note: [(AI resume non-profit, #link("https://resumify.org")[resumify.org])], stack: "LLM agents, OpenAI API, ElevenLabs, Next.js, Supabase, Vercel, Render")[
  - Built the platform end to end: job seekers speak or type, including in Singlish, and an LLM agent writes their resume.
  - Delivered AI resume services to *600+ users* with Yellow Ribbon Singapore, HTX and the Singapore Prison Service.
  - Secured *SGD 24,000* in National Youth Council funding and signed a 12-month MOU with Yellow Ribbon Singapore.
  - Trained career facilitators at SPD (Society for the Physically Disabled); featured in #link("https://www.businesstimes.com.sg/videos/these-nsfs-built-an-ai-platform-that-turns-singlish-into-resumes-campus-to-commerce/6384235201112")[The Business Times] and #link("https://www.zaobao.com.sg/realtime/singapore/story20250729-7237751")[Lianhe Zaobao].
]

#entry("AI Engineer (Volunteer)", [2025 #dash 2026], "Republic of Singapore Air Force (RAiD)", "Singapore", stack: "Speech recognition, speaker diarisation, LLM serving, PyTorch, edge deployment")[
  - Built *real-time air traffic control transcription*, trialled on control-room edge devices; won the *RSAF Vanguard Award* for innovation.
  - Fine-tuned parakeet-tdt and canary-1b with NVIDIA NeMo, feeding a Qwen3 reasoning layer served with vLLM.
]

#entry("AI Intern", [Apr 2024 #dash Jun 2024], "Bifrost AI", "Singapore", note: "(Sequoia-backed Series A synthetic data startup)", stack: "Computer vision, object detection, generative models, domain adaptation")[
  - Raised tank detection *accuracy by 16%* with ST Engineering's unmanned vehicles team, tuning YOLOv6-lite.
  - Prototyped a zero-shot tool for DSTA that uses CLIP and JinaCLIP embeddings to find gaps in training data.
  - Fine-tuned Stability AI's VAE to better reconstruct text and fine detail for synthetic-to-real adaptation.
]

#entry("AI Engineer Intern", [Apr 2023 #dash Mar 2024], "GovTech Singapore, Video Analytics", "Singapore", stack: "Computer vision, zero-shot learning, AWS (EKS, SageMaker), explainable AI")[
  - As sole engineer, built both the ML pipeline and the backend of a system the Municipal Services Office (MSO) ran in production to classify *thousands of residents' reports a day*.
  - Refined the MSO pipeline using agency feedback, reaching *91% accuracy* on edge cases it had been missing.
  - Cut *API latency to a third* across all GPU instances by adding concurrency and parallel processing to production endpoints.
  - Built NParks animal detection that beat *AWS Rekognition by 34.3%* and earlier models by *9%* in average precision; presented it to the executive board and *secured funding*.
  - Red-teamed GovTech's AI Image Detector with custom-trained LoRAs simulating locally contextualised deepfakes.
]

// ---------- projects ----------
#section("Projects")

#row([*NUS College Dinner Ticketing*, Team Lead (#link("https://ticket.nusc.club")[ticket.nusc.club])], [Oct 2026 #dash Present])
#block(above: 0.35em, below: 0.45em, text(size: 0.95em, emph[TypeScript, Next.js, React, Prisma, Postgres (Neon), GitHub Actions, Vercel]))
- Led 3 engineers, a UI/UX designer and a PM to ship QR ticketing and check-in for a *900+ attendee* dinner.
- Replaced manual name look-ups that had left some attendees queuing for about half an hour at past events.
- Built the data model, CSV import and admin tools; hashed ticket tokens and encrypted RSVP answers at rest.
- Set up CI/CD: type checks, tests against a real Postgres, and automatic preview and production deploys.
#v(gap * 0.4)

#row([*LLM Agent Controlling Minecraft* (independent research project) #h(0.3em)|#h(0.3em) #emph[Node.js, Java (Fabric), SQLite, OpenRouter]], [2026])
- Designed a harness where a low-cost LLM plans actions while code executes each step and checks it against live game state.
#v(gap * 0.4)

#row([*Air Traffic Control Automatic Speech Recognition (ATC-ASR)* (#link("https://huggingface.co/qenneth")[huggingface.co/qenneth])], [2025])
- *5.99% word error rate* on the Jacktol test split, against 6.5% for Whisper large-v3; *reached 2,000+ monthly downloads*.
#v(gap * 0.4)

// ---------- publications ----------
#section("Publications")

#block(breakable: false, below: 0.9em, {
  row(emph[Crowdsource, Crawl, or Generate? Creating SEA-VL, a Multicultural Vision-Language Dataset for Southeast Asia],
    link("https://aclanthology.org/2025.acl-long.916/")[ACL 2025])
  [
    - Co-authored with 100+ SEACrowd researchers; annotated Myanmar-specific imagery and contributed to the writing.
  ]
})

// ---------- awards ----------
#section("Awards and Leadership")

#block(below: 0.9em, {
  set block(spacing: 0.5em)
  row[*DSTA BrainHack CODE_EXP*: finalist; built a "pocket data scientist" advising hawkers on sales and demand trends][2024]
  row[*Founder, SP Competitive Programming Interest Group* (150+ members); *Vice President, SP AI Club*][2022]
})

// ---------- skills ----------
#section("Skills")

#block({
  set par(justify: false)
  [*Languages*: Python, TypeScript, C++, Java, JavaScript, SQL, Bash \ ]
  [*Machine Learning*: PyTorch, Hugging Face, NVIDIA NeMo, vLLM, OpenAI API, scikit-learn, NumPy, Pandas, OpenCV \ ]
  [*Web and Cloud*: Next.js, React, Node.js, Supabase, Postgres, Prisma, AWS (EKS, SageMaker), Docker, GitHub Actions]
})
