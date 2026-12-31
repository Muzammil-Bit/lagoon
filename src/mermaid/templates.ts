export interface Template {
  /** Mermaid's name for the diagram type. */
  type: string
  name: string
  group: 'Flows' | 'Software' | 'Planning' | 'Charts' | 'Ideas'
  code: string
}

/** A small working example of every diagram type Mermaid draws. */
export const TEMPLATES: Template[] = [
  {
    type: 'flowchart',
    name: 'Flowchart',
    group: 'Flows',
    code: `flowchart LR
  start([Start]) --> check{Ready?}
  check -->|Yes| work[Do the work]
  check -->|No| wait[Prepare]
  wait --> check
  work --> done([Done])
`,
  },
  {
    type: 'swimlane',
    name: 'Swimlanes',
    group: 'Flows',
    code: `swimlane-beta
  subgraph customer [Customer]
    ask[Place order]
    get[Receive parcel]
  end
  subgraph shop [Shop]
    pack[Pack order]
    ship[Hand to courier]
  end
  ask --> pack --> ship --> get
`,
  },
  {
    type: 'state',
    name: 'State diagram',
    group: 'Flows',
    code: `stateDiagram-v2
  [*] --> Draft
  Draft --> Review: Submit
  Review --> Draft: Request changes
  Review --> Published: Approve
  Published --> [*]
`,
  },
  {
    type: 'sequence',
    name: 'Sequence diagram',
    group: 'Flows',
    code: `sequenceDiagram
  actor User
  participant App
  participant API
  User->>App: Sign in
  App->>API: Check password
  API-->>App: Session token
  App-->>User: Welcome back
`,
  },
  {
    type: 'zenuml',
    name: 'ZenUML',
    group: 'Flows',
    code: `zenuml
  title Place an order
  Client->Shop.order() {
    Stock.reserve()
    return receipt
  }
`,
  },
  {
    type: 'journey',
    name: 'User journey',
    group: 'Flows',
    code: `journey
  title Buying a ticket
  section Find
    Search for a route: 4: Traveller
    Compare prices: 2: Traveller
  section Buy
    Enter details: 3: Traveller
    Pay: 5: Traveller, Bank
`,
  },
  {
    type: 'agentflow',
    name: 'Agent flow',
    group: 'Flows',
    code: `agentflow-beta
  ask[Question] --> plan[Plan]
  plan --> search[Search]
  search --> answer[Answer]
`,
  },
  {
    type: 'class',
    name: 'Class diagram',
    group: 'Software',
    code: `classDiagram
  class Order {
    +int id
    +Date placed
    +total() Money
  }
  class Item {
    +string name
    +int quantity
  }
  Customer "1" --> "*" Order : places
  Order *-- Item
`,
  },
  {
    type: 'er',
    name: 'Entity relationship',
    group: 'Software',
    code: `erDiagram
  CUSTOMER ||--o{ ORDER : places
  ORDER ||--|{ ITEM : contains
  CUSTOMER {
    int id PK
    string email
  }
  ORDER {
    int id PK
    date placed
  }
`,
  },
  {
    type: 'usecase',
    name: 'Use cases',
    group: 'Software',
    code: `usecase-beta
  actor Customer
  Customer --> "Browse products"
  Customer --> "Place order"
`,
  },
  {
    type: 'requirement',
    name: 'Requirements',
    group: 'Software',
    code: `requirementDiagram
  requirement login {
    id: 1
    text: Users can sign in
    risk: high
    verifymethod: test
  }
  element login_test {
    type: "test suite"
  }
  login_test - verifies -> login
`,
  },
  {
    type: 'architecture',
    name: 'Architecture',
    group: 'Software',
    code: `architecture-beta
  group api(cloud)[API]
  service db(database)[Database] in api
  service server(server)[Server] in api
  service web(internet)[Web]
  web:R --> L:server
  server:R --> L:db
`,
  },
  {
    type: 'c4',
    name: 'C4 context',
    group: 'Software',
    code: `C4Context
  title Online shop
  Person(customer, "Customer", "Buys things")
  System(shop, "Shop", "Takes orders")
  System_Ext(bank, "Bank", "Takes payments")
  Rel(customer, shop, "Orders from")
  Rel(shop, bank, "Charges cards with")
`,
  },
  {
    type: 'block',
    name: 'Blocks',
    group: 'Software',
    code: `block-beta
  columns 3
  web["Web app"] space api["API"]
  web --> api
  store[("Storage")]:3
`,
  },
  {
    type: 'gitGraph',
    name: 'Git history',
    group: 'Software',
    code: `gitGraph
  commit id: "Start"
  branch feature
  commit id: "Build it"
  commit id: "Test it"
  checkout main
  commit id: "Hotfix"
  merge feature tag: "v1.0"
`,
  },
  {
    type: 'packet',
    name: 'Network packet',
    group: 'Software',
    code: `packet-beta
  title UDP header
  0-15: "Source port"
  16-31: "Destination port"
  32-47: "Length"
  48-63: "Checksum"
`,
  },
  {
    type: 'json',
    name: 'JSON',
    group: 'Software',
    code: `json-beta
{
  "name": "Lagoon",
  "tags": ["diagram", "editor"],
  "owner": { "team": "Design" }
}
`,
  },
  {
    type: 'railroad',
    name: 'Railroad (grammar)',
    group: 'Software',
    code: `railroad-beta
  greeting = sequence(terminal("Hello"), optional(terminal("dear")), nonterminal("name"));
`,
  },
  {
    type: 'eventmodeling',
    name: 'Event model',
    group: 'Software',
    code: `eventmodeling
tf 01 ui Checkout
tf 02 cmd PlaceOrder
tf 03 evt OrderPlaced
`,
  },
  {
    type: 'treeView',
    name: 'File tree',
    group: 'Software',
    code: `treeView-beta
  "project"
    "src"
      "main.ts"
      "app.ts"
    "README.md"
`,
  },
  {
    type: 'gantt',
    name: 'Gantt chart',
    group: 'Planning',
    code: `gantt
  title Website launch
  dateFormat YYYY-MM-DD
  section Design
    Wireframes :done, wire, 2027-01-04, 5d
    Visual design :active, visual, after wire, 7d
  section Build
    Front end :front, after visual, 10d
    Launch :milestone, after front, 0d
`,
  },
  {
    type: 'timeline',
    name: 'Timeline',
    group: 'Planning',
    code: `timeline
  title Company history
  2021 : Founded
  2023 : First product : Ten customers
  2026 : New office
`,
  },
  {
    type: 'kanban',
    name: 'Kanban board',
    group: 'Planning',
    code: `kanban
  todo[To do]
    docs[Write the guide]
  doing[In progress]
    build[Build the editor]
  done[Done]
    name[Pick a name]
`,
  },
  {
    type: 'pie',
    name: 'Pie chart',
    group: 'Charts',
    code: `pie showData
  title Where time goes
  "Building" : 55
  "Meetings" : 25
  "Email" : 20
`,
  },
  {
    type: 'xychart',
    name: 'Bar and line chart',
    group: 'Charts',
    code: `xychart-beta
  title "Orders per month"
  x-axis [Jan, Feb, Mar, Apr, May]
  y-axis "Orders" 0 --> 100
  bar [32, 45, 60, 58, 81]
  line [32, 45, 60, 58, 81]
`,
  },
  {
    type: 'quadrantChart',
    name: 'Quadrant chart',
    group: 'Charts',
    code: `quadrantChart
  title What to build next
  x-axis Low effort --> High effort
  y-axis Low value --> High value
  quadrant-1 Plan it
  quadrant-2 Do it now
  quadrant-3 Maybe later
  quadrant-4 Skip it
  Search: [0.3, 0.8]
  Dark mode: [0.2, 0.4]
  Offline: [0.8, 0.7]
`,
  },
  {
    type: 'radar',
    name: 'Radar chart',
    group: 'Charts',
    code: `radar-beta
  title Skills
  axis design["Design"], code["Code"], writing["Writing"], data["Data"]
  curve now["Now"]{3, 4, 2, 3}
  curve goal["Goal"]{4, 5, 4, 4}
  max 5
`,
  },
  {
    type: 'sankey',
    name: 'Sankey',
    group: 'Charts',
    code: `sankey-beta
Visitors,Signed up,40
Visitors,Left,60
Signed up,Paying,25
Signed up,Free,15
`,
  },
  {
    type: 'treemap',
    name: 'Treemap',
    group: 'Charts',
    code: `treemap-beta
"Budget"
    "People": 60
    "Tools": 15
    "Marketing": 25
`,
  },
  {
    type: 'venn',
    name: 'Venn diagram',
    group: 'Charts',
    code: `venn-beta
  set A["Fast"]
  set B["Cheap"]
  union A,B["Not good"]
`,
  },
  {
    type: 'mindmap',
    name: 'Mind map',
    group: 'Ideas',
    code: `mindmap
  root((Holiday))
    Places
      Beach
      Mountains
    Budget
      Flights
      Hotels
    Dates
`,
  },
  {
    type: 'ishikawa',
    name: 'Fishbone',
    group: 'Ideas',
    code: `ishikawa-beta
  Late deliveries
    People
      Too few drivers
    Process
      Manual routing
    Equipment
      Old vans
`,
  },
  {
    type: 'cynefin',
    name: 'Cynefin',
    group: 'Ideas',
    code: `cynefin-beta
  complex
    "New market"
  complicated
    "Tax rules"
  clear
    "Password reset"
  chaotic
    "Outage"
`,
  },
  {
    type: 'wardley',
    name: 'Wardley map',
    group: 'Ideas',
    code: `wardley-beta
title Tea shop
anchor Customer [0.95, 0.63]
component Cup of tea [0.79, 0.61]
component Kettle [0.43, 0.35]
Customer -> Cup of tea
Cup of tea -> Kettle
`,
  },
]

const firstWord = (code: string) =>
  /^[\w-]+/.exec(
    code
      .replace(/^\s*---\r?\n[\s\S]*?\n---/, '')
      .replace(/%%.*$/gm, '')
      .trim(),
  )?.[0] ?? ''
const plain = (word: string) => word.toLowerCase().replace(/-(beta|v2|elk)$/, '')
const KINDS = new Map([...TEMPLATES.map((t) => [plain(firstWord(t.code)), t.name] as const), ['graph', 'Flowchart']])

/** A diagram type's everyday name, read from the first word of its code. */
export function kindOf(code: string): string {
  const word = plain(firstWord(code))
  return KINDS.get(word) ?? (word.startsWith('c4') ? 'C4' : 'Diagram')
}

export type Group = Template['group']
export const GROUPS: Group[] = ['Flows', 'Software', 'Planning', 'Charts', 'Ideas']

/** The part of the gallery a diagram's type belongs to. */
export function groupOf(code: string): Group {
  const kind = kindOf(code)
  return TEMPLATES.find((t) => t.name === kind)?.group ?? (kind === 'C4' ? 'Software' : 'Flows')
}
