export interface Section { title: string; body: string[]; table?: { head: string[]; rows: string[][]; note?: string } }
export interface Project {
  slug: string
  name: string
  when: string
  role: string
  line: string
  stack: string
  /** Where a visitor can use it. Shown right under the name. */
  live: [string, string][]
  links: [string, string][]
  study?: Section[]
}

export const projects: Project[] = [
  {
    slug: 'mock-portal',
    name: 'AceIIIT mock portal',
    when: '2026, ongoing',
    role: 'Development lead',
    line: 'Online mock examination platform for UGEE, the IIIT Hyderabad undergraduate entrance exam. Used by more than 1,100 students.',
    stack: 'Node.js, Express, MongoDB, JavaScript',
    live: [['aceiiit.in', 'https://aceiiit.in'], ['mock.aceiiit.in', 'https://mock.aceiiit.in']],
    links: [],
    study: [
      { title: 'Problem', body: [
        'UGEE candidates need practice under real exam conditions: two sections, a strict time limit, negative marking and a rank. If the browser controls the timer or the score, neither is reliable.',
      ] },
      { title: 'Role', body: [
        'I lead development of the exam engine, scoring, authentication and access control, the admin tools for building tests, and the performance analysis shown to students.',
      ] },
      { title: 'Key decisions', body: [
        'The server controls the exam. It sets every deadline, allows one active session per student and calculates the score. A student who changes device keeps the same deadline and answers, so no extra time can be gained.',
        'Repeated submissions are safe. If a connection drops and the browser submits again, the attempt is still closed only once.',
        'AI is limited to study advice. An optional language model turns results into a revision plan. Scoring, ranks and access are handled by conventional code, and submission never waits for the model.',
      ] },
      { title: 'Testing', body: [
        'The repository documents 43 test suites with 356 tests, covering exam timing, scoring, payments, access and privacy. Separate browser tests complete a full exam, and a load test simulates 20 to 150 concurrent students.',
      ] },
      { title: 'Limitations', body: [
        'A web application cannot prove that a remote candidate is working alone. The portal records signals for human review and does not cancel attempts automatically.',
      ] },
    ],
  },
  {
    slug: 'stride',
    name: 'Stride',
    when: 'November 2026, ongoing',
    role: 'Sole developer',
    line: 'Android step counter with home-screen widgets and in-app updates. Its motion counter was evaluated on 117 labelled walks.',
    stack: 'Java, Android sensors, PyTorch for experiments',
    live: [['Download for Android', 'https://github.com/apj21-s/android-step-counter/releases/latest/download/Stride.apk']],
    links: [['All versions', 'https://github.com/apj21-s/android-step-counter/releases'], ['Source code', 'https://github.com/apj21-s/android-step-counter']],
    study: [
      { title: 'Problem', body: [
        'The first motion counter was accurate with the phone in the hand but not in a pocket, where leg movement adds a second signal to each step. Average error on recorded pocket walks was 45.6%.',
      ] },
      { title: 'Evaluation', body: [
        'Each version was evaluated on a public dataset from the University of Cambridge: 117 labelled walks by 27 people, with the phone held, in pockets and in bags.',
      ], table: {
        head: ['Method', 'Hand', 'Pocket', 'Bag', 'All walks'],
        rows: [
          ['First version', '8.2%', '45.6%', '7.8%', '22.3%'],
          ['Final motion counter', '2.7%', '5.5%', '2.5%', '3.8%'],
          ['Small neural network', '7.1%', '6.8%', '7.4%', '7.3%'],
        ],
        note: 'Average error in step count; lower is better. "All walks" also includes walks recorded while typing. The neural network was evaluated on people who were not in its training data.',
      } },
      { title: 'Result', body: [
        'The peak-based counter was more accurate than the neural network and is the version used in the app. The network remains available in a lab mode for comparison.',
      ] },
      { title: 'Limitations', body: [
        'Settings were selected on half of the participants. On the other half, the peak-based counter had an error of 3.7%, consistent with the overall result. The phones in the dataset had no built-in step sensor, so these figures describe the motion counter alone. In the app, pocket and bag counts come from the phone’s own step sensor.',
      ] },
    ],
  },
  {
    slug: 'artora',
    name: 'Artora by June',
    when: 'July 2026, ongoing',
    role: 'Freelance design and development',
    line: 'Online shop and custom-order system for an artist who hand-paints tote bags. Client project.',
    stack: 'Node.js, Express, MongoDB, JavaScript',
    live: [['artorabyjune.vercel.app', 'https://artorabyjune.vercel.app']],
    links: [['Public copy of the code', 'https://github.com/apj21-s/artorabyjune-showcase']],
    study: [
      { title: 'Brief', body: [
        'June sells ready-made tote bags and paints custom ones to order. The site had to handle both types of order, reflect a handmade product, and be manageable by one person without programming knowledge.',
      ] },
      { title: 'Role', body: [
        'I designed and built the complete site: visual design, illustration, shop, custom-order workflow, payments and admin panel.',
      ] },
      { title: 'Key decisions', body: [
        'Custom orders follow four steps. Customers describe the design they want, receive a sketch and a quote, pay half in advance, and track each painting stage.',
        'UPI payments need no payment gateway. Customers pay by UPI and submit the reference number with a screenshot. The number is read from the screenshot on the customer’s own device, and June checks it against the bank record.',
        'Each payment can be used only once. Prices are calculated on the server, each reference number is reserved once, and approving an order twice has no effect.',
      ] },
      { title: 'Administration', body: [
        'The admin panel opens with the tasks that need attention. Orders received on Instagram and WhatsApp can be added by hand, and then use the same stock, email and tracking system as website orders.',
      ] },
      { title: 'Limitations', body: [
        'Payments are verified manually. This suits a small studio, but not a shop with a high volume of orders.',
      ] },
    ],
  },
  {
    slug: 'ayojon', name: 'Ayojon', when: 'Autumn 2026, ongoing', role: 'Designer and developer',
    line: 'Event registration site for the Bengali community at IIIT Hyderabad: 400+ registrations for Mahalaya, UPI payments, and QR passes verified at entry.',
    stack: 'Next.js, PostgreSQL', live: [['bangiyasamiti-iiith.vercel.app', 'https://bangiyasamiti-iiith.vercel.app']], links: [],
  },
  {
    slug: 'habi', name: 'HABI', when: '10 to 11 October 2026', role: 'Team project, Megathon',
    line: 'Rates the sustainability of a home and compares three retrofit plans. All figures are calculated by a scoring engine.',
    stack: 'React, TypeScript', live: [], links: [],
  },
  {
    slug: 'nasiko', name: 'Request classifier for Nasiko', when: 'October 2026', role: 'Co-developer, buildathon',
    line: 'Selects which model should handle a request. 82.2% accuracy on 219 held-out samples, with 21% routed to the larger hosted model. Submitted as a pull request, which was closed without being merged.',
    stack: 'Rust, machine learning', live: [], links: [['Pull request', 'https://github.com/Nasiko-Labs/nasiko/pull/332']],
  },
  {
    slug: 'desktop', name: 'Ubuntu desktop setup', when: 'November 2026', role: 'Solo project',
    line: 'Custom GNOME extensions, scripts and services, installed on a new machine with one script.',
    stack: 'JavaScript, Python, Bash', live: [], links: [['Source code', 'https://github.com/apj21-s/ubuntu_extension_marco-']],
  },
]
export const studies = projects.filter((p) => p.study)
/** A link that leaves the site, or opens the resume, gets a tab of its own. A download needs none. */
export const away = (url: string) => (/^https?:|\.pdf$/.test(url) && !url.endsWith('.apk') ? { target: '_blank', rel: 'noopener' } : {})
export const email = 'arkaprava.jana@research.iiit.ac.in'
