// Kenneth Chen Ko Han, resume (self-contained, no external packages)
// Font: New Computer Modern (bundled with Typst). Paper: --input paper=a4 (default) or us-letter.

#set document(title: "Kenneth Chen Ko Han, Resume", author: "Kenneth Chen Ko Han")
#let paper = sys.inputs.at("paper", default: "a4")
// A4 is 18 mm taller than US Letter: spend that height on air, not on an empty band.
#let gap = if paper == "a4" { 0.9em } else { 0.65em }
#set page(paper: paper, margin: (x: 0.5in, y: 0.5in))
#set text(font: "New Computer Modern", size: 8.6pt, lang: "en", ligatures: false)
#set par(justify: true, spacing: 0.65em, leading: if paper == "a4" { 0.72em } else { 0.6em })
#set list(marker: [•], indent: 0pt, body-indent: 0.5em)
#set block(spacing: 0.65em)
// Name, section headings and links use #26282b; body text and rules are pure black (matches the original).
#let ink = rgb("#26282b")
#show link: set text(fill: ink)
#show link: underline

// The phone number is a build input on purpose. The public PDF is compiled
// without --input phone, so it ships the placeholder and never the real number;
// the real number only ever appears after the browser decrypts the contact blob
// at kohan.sh/generate. See scripts/encrypt-contact.mjs.
#let phone = sys.inputs.at("phone", default: "+65 XXXX XXXX")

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
    (phone, link("mailto:kenneth.chen1337@gmail.com")[kenneth.chen1337\@gmail.com]).join("  |  ")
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

#row([*National University of Singapore* #h(0.3em)|#h(0.3em) B.Comp. in Computer Science (NUS College), Minor in Mathematics], [Aug 2026 #dash May 2029])
#block(above: 0.35em, below: 0.75em)[NUS Merit Scholarship]
#row([*Singapore Polytechnic* #h(0.3em)|#h(0.3em) Diploma in Applied AI and Analytics, CGPA 4.0/4.0], [Apr 2021 #dash Apr 2024])
#block(above: 0.35em)[Lee Kuan Yew Award for Mathematics & Science (top tech graduate), IMDA Gold Medal, SP Scholarship]

// ---------- work experience ----------
#section("Work Experience")

#entry("Team Lead", [Oct 2026 #dash Present], "NUS College Club", "Singapore", stack: "Full-stack development, data security, team leadership")[
  - Shipped the end-of-semester dinner ticketing system (#link("https://ticket.nusc.club")[ticket.nusc.club]) for *900+ attendees*, leading 3 engineers and 1 PM.
  - Built QR-code check-in with atomic updates and encrypted student data, in line with NUS data privacy policy.
]

#entry("Co-founder and AI Lead", [Nov 2023 #dash Aug 2026], "Resumify", "Singapore", note: [(AI resume non-profit, #link("https://resumify.org")[resumify.org])], stack: "LLM agents, OpenAI API, ElevenLabs, Next.js, Supabase, Vercel, Render")[
  - Delivered AI resume services to *600+ users*, built with YellowRibbon.gov.sg, HTX and the Singapore Prison Service.
  - Secured *SGD 24,000* in National Youth Council funding and signed a 12-month MOU with YellowRibbon.
  - Built the LLM-agent platform end to end; featured in #link("https://www.businesstimes.com.sg/videos/these-nsfs-built-an-ai-platform-that-turns-singlish-into-resumes-campus-to-commerce/6384235201112")[The Business Times] and #link("https://www.zaobao.com.sg/realtime/singapore/story20250729-7237751")[Lianhe Zaobao].
  - Collaborated with SPD (Society for the Physically Disabled); hosted a session training career facilitators to use the platform.
]

#entry("AI Engineer (Volunteer)", [Oct 2023 #dash Jun 2026], "Republic of Singapore Air Force (RAiD)", "Singapore", stack: "Speech recognition, speaker diarisation, LLM serving, PyTorch, edge deployment")[
  - Deployed *real-time Air Traffic Control transcription* on control-room edge devices; presented the system to the Chief of Air Force.
  - Fine-tuned parakeet-tdt and canary-1b with NVIDIA NeMo, feeding a Qwen3 reasoning layer served with vLLM.
  - Built an LLM-powered internal search tool at a RAiD hackathon hosted at Microsoft's office.
]

#entry("AI Intern", [Apr 2024 #dash Jun 2024], "Bifrost AI", "Singapore", note: "(Sequoia-backed Series A synthetic data startup)", stack: "Computer vision, object detection, generative models, domain adaptation")[
  - Lifted tank detection accuracy *16%+* by tuning YOLOv6-lite for incremental learning with ST Engineering's Unmanned Vehicles Team.
  - Fine-tuned a StabilityAI VAE to better reconstruct text and fine detail for synthetic-to-real domain adaptation.
  - Prototyped a zero-shot JinaCLIP method to visualise missing data for NASA, BigBear AI and DSTA.
]

#entry("AI Engineer Intern", [Apr 2023 #dash Mar 2024], "GovTech Singapore, Video Analytics", "Singapore", stack: "Computer vision, zero-shot learning, AWS (EKS, SageMaker), explainable AI")[
  - Led AI engineering of a computer vision pipeline classifying *thousands of daily municipal reports* for MSO's OneService App.
  - Secured *executive-board funding* for NParks animal welfare detection using OWLv2 and Bayesian optimisation.
  - Red-teamed GovTech's AI Image Detector with custom-trained LoRAs simulating locally contextualised deepfakes.
  - Prototyped an explainability method for object detection using SegGPT and SAM.
]

// ---------- projects ----------
#section("Projects")

#row([*LLM Agent Controlling Minecraft* (independent research project) #h(0.3em)|#h(0.3em) #emph[Node.js, Java (Fabric), SQLite, OpenRouter]], [2026])
- Researching how far better planning and execution code, not a bigger model, can take a low-cost LLM (DeepSeek V4.1 Flash).
- Carries out plain-language requests like "get six hay bales": gathers resources, crafts tools, smelts, navigates terrain and hands items over.
- Designed a harness where the model plans actions, code executes each step and checks completion against live game state.
#v(gap * 0.4)

#row([*Air Traffic Control Automatic Speech Recognition (ATC-ASR)* (#link("https://huggingface.co/qenneth")[huggingface.co/qenneth])], [2025])
- Reached a state-of-the-art *5.99% word error rate* on the Jacktol ATC-ASR test split by fine-tuning parakeet-tdt-0.6b-v3 with NVIDIA NeMo in under an hour on one H200; averages *500+ Hugging Face downloads a month*.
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
  row[*USA Computing Olympiad*: Gold Division][2025]
  row[*DSTA BrainHack CODE_EXP*: finalist; built a "pocket data scientist" advising hawkers on sales and demand trends][2024]
  row[*TCS CodeVita S10*: 8th of 100,000+ students globally; Grand Finalist in Hyderabad][2023]
  row[*Founder, SP Competitive Programming Interest Group*: grew a 150+ member community; ran 3 workshops and 3 contests][2022]
  row[*Vice President, SP AI Club*: organised a hackathon across all 5 polytechnics, sponsored by Google and AI Singapore][2022]
})

// ---------- skills ----------
#section("Skills")

#block({
  set par(justify: false)
  [*AI*: LLM agents, speech recognition, computer vision, fine-tuning (LoRA), model evaluation, edge deployment \ ]
  [*Languages*: Python, C++, TypeScript, JavaScript, SQL, Bash \ ]
  [*Machine Learning*: PyTorch, Hugging Face, NVIDIA NeMo, vLLM, OpenAI API, scikit-learn, NumPy, Pandas, OpenCV, Hyperopt \ ]
  [*Web and Cloud*: Next.js, React, Node.js, Supabase, SQLite, AWS (EKS, SageMaker), Docker, Vercel, Render, Git]
})
