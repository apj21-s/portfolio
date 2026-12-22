export interface Section { title: string; body: string[]; table?: { head: string[]; rows: string[][]; note?: string } }
export interface Project {
  slug: string
  name: string
  when: string
  role: string
  line: string
  stack: string
  links: [string, string][]
  study?: Section[]
}

export const projects: Project[] = [
  {
    slug: 'mock-portal',
    name: 'AceIIIT mock portal',
    when: '2026, ongoing',
    role: 'Development lead',
    line: 'Timed mock exams for UGEE, the IIIT Hyderabad entrance test. Used by more than 1,100 students.',
    stack: 'Node.js, Express, MongoDB, plain JavaScript',
    links: [['Mock portal', 'https://mock.aceiiit.in'], ['AceIIIT', 'https://aceiiit.in'], ['Code', 'https://github.com/apj21-s/aceiiit-mock-portal-secure']],
    study: [
      { title: 'The problem', body: [
        'Students preparing for UGEE need practice that behaves like the real exam: two sections, a strict clock, negative marking, and a rank at the end. If the browser keeps the clock or the score, neither can be trusted.',
      ] },
      { title: 'My part', body: [
        'I lead development: the exam engine, scoring, sign-in and access, the admin tools used to build tests, and the analysis students see afterwards.',
      ] },
      { title: 'Decisions that shaped it', body: [
        'The server owns the exam. It sets every deadline, allows one active session per student, and works out the score. Moving to another device keeps the original deadline and answers, so it cannot be used to gain time.',
        'Submitting twice is safe. Networks drop at the worst moment, so repeated submissions finish the same attempt once.',
        'AI explains, but never decides. An optional language model turns measured results into a revision plan. Scoring, ranks and access are ordinary code, and submitting an exam never waits for the model.',
      ] },
      { title: 'How I know it works', body: [
        'The repository documents 43 test suites with 356 tests, covering exam timing, scoring, payments, access and privacy. Separate browser tests take a full exam, and a load test runs 20 to 150 students at once.',
      ] },
      { title: 'Limits', body: [
        'No web page can prove that a student at home is working alone. The portal records signals for a person to review and does not cancel attempts by itself.',
      ] },
    ],
  },
  {
    slug: 'stride',
    name: 'Stride',
    when: 'November 2026, ongoing',
    role: 'Solo project',
    line: 'An Android step counter, and a long fight with one hard case: the phone in your pocket.',
    stack: 'Java, Android sensors, PyTorch for experiments',
    links: [['Code', 'https://github.com/apj21-s/android-step-counter']],
    study: [
      { title: 'The problem', body: [
        'My first motion counter did well with the phone in a hand and badly in a pocket, where the leg swings the phone as well as the step shaking it. On recorded pocket walks its average error was 45.6%.',
      ] },
      { title: 'How I tested it', body: [
        'I scored each version on a public dataset from Cambridge: 117 labelled walks by 27 people, with the phone held, in pockets and in bags.',
      ], table: {
        head: ['Method', 'Hand', 'Pocket', 'Bag', 'All walks'],
        rows: [
          ['First version', '8.2%', '45.6%', '7.8%', '22.3%'],
          ['Final motion counter', '2.7%', '5.5%', '2.5%', '3.8%'],
          ['Small neural network', '7.1%', '6.8%', '7.4%', '7.3%'],
        ],
        note: 'Average error in the number of steps; lower is better. "All walks" also includes walks recorded while typing. The network was scored on people it had never seen.',
      } },
      { title: 'What I learned', body: [
        'The neural network lost to a simpler peak counter, so the simpler method shipped. The network stays in a lab mode for comparison.',
      ] },
      { title: 'Limits', body: [
        'I searched for settings on half of the people. On the other half, the peak counter scored 3.7%, so the result held. Those phones had no built-in step chip, so this measures the motion counter alone. In the app, pocket and bag counts come from the phone’s own chip.',
      ] },
    ],
  },
  {
    slug: 'artora',
    name: 'Artora by June',
    when: 'July 2026, ongoing',
    role: 'Freelance, design and build',
    line: 'A shop and commission studio for an artist who hand-paints tote bags. Client project.',
    stack: 'Node.js, Express, MongoDB, plain JavaScript',
    links: [['Live shop', 'https://artorabyjune.vercel.app'], ['Portfolio copy of the code', 'https://github.com/apj21-s/artorabyjune-showcase']],
    study: [
      { title: 'The brief', body: [
        'June sells ready-made totes and paints custom ones from customers’ memories. The site had to feel handmade, take both kinds of order, and be run by one person who does not write code.',
      ] },
      { title: 'My part', body: [
        'Everything on the site: design, illustration, the shop, the custom-order flow, payments and the admin studio.',
      ] },
      { title: 'Decisions that shaped it', body: [
        'A letter instead of a form. Customers write a “Dear June” letter, get a sketch and a quote, pay half, and follow each painting stage.',
        'Payments without a gateway. Customers pay by UPI and send the reference number and a screenshot. The number is read from the screenshot on their own device, and June matches it with her bank.',
        'One transfer cannot pay for two orders. Prices are worked out on the server, each reference number is reserved once, and approving twice changes nothing.',
      ] },
      { title: 'Built for its owner', body: [
        'The admin opens on what needs attention today. June can also enter orders from Instagram and WhatsApp, which then get the same stock, emails and tracking as orders from the site.',
      ] },
      { title: 'Limits', body: [
        'June still checks each payment by hand. That suits a small studio and would not suit a busy one.',
      ] },
    ],
  },
  {
    slug: 'ayojon', name: 'Ayojon', when: 'Autumn 2026, ongoing', role: 'Designer and developer',
    line: 'Event site for the Bengali community at IIIT Hyderabad: 400+ registrations for Mahalaya, UPI payments, and QR passes checked at the gate.',
    stack: 'Next.js, PostgreSQL', links: [['Live site', 'https://bangiyasamiti-iiith.vercel.app'], ['Code', 'https://github.com/apj21-s/bongiosomiti-iiith']],
  },
  {
    slug: 'habi', name: 'HABI', when: '10 to 11 October 2026', role: 'Team project, Megathon',
    line: 'Shows a homeowner how green their home is and compares three retrofit plans. Every number comes from the scoring engine, not the page.',
    stack: 'React, TypeScript', links: [],
  },
  {
    slug: 'nasiko', name: 'Request classifier for Nasiko', when: 'October 2026', role: 'Co-developer, buildathon',
    line: 'Decides which model should handle a request. 82.2% accurate on 219 held-out samples, sending 21% to the larger hosted model. Submitted as a pull request; it was closed without being merged.',
    stack: 'Rust, machine learning', links: [['Pull request', 'https://github.com/Nasiko-Labs/nasiko/pull/332']],
  },
  {
    slug: 'desktop', name: 'My Ubuntu desktop', when: 'November 2026', role: 'Solo project',
    line: 'Custom GNOME extensions, helper scripts and services, rebuilt on a new machine by one script.',
    stack: 'JavaScript, Python, Bash', links: [['Code', 'https://github.com/apj21-s/ubuntu_extension_marco-']],
  },
]
export const studies = projects.filter((p) => p.study)
export const email = 'arkaprava.jana@research.iiit.ac.in'
