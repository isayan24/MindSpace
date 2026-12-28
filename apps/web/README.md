Welcome to your new TanStack Start app!

# Getting Started

To run this application:

```bash
pnpm install
pnpm dev
```

# Building For Production

To build this application for production:

```bash
pnpm build
```

## Styling

This project uses [Tailwind CSS](https://tailwindcss.com/) for styling.

### Removing Tailwind CSS

If you prefer not to use Tailwind CSS:

1. Remove the demo pages in `src/routes/demo/`
2. Replace the Tailwind import in `src/styles.css` with your own styles
3. Remove `tailwindcss()` from the plugins array in `vite.config.ts`
4. Remove `@tailwindcss/vite` and `tailwindcss` from `package.json`



## Routing

This project uses [TanStack Router](https://tanstack.com/router) with file-based routing. Routes are managed as files in `src/routes`.

### Adding A Route

To add a new route to your application just add a new file in the `./src/routes` directory.

TanStack will automatically generate the content of the route file for you.

Now that you have two routes you can use a `Link` component to navigate between them.

### Adding Links

To use SPA (Single Page Application) navigation you will need to import the `Link` component from `@tanstack/react-router`.

```tsx
import { Link } from "@tanstack/react-router";
```

Then anywhere in your JSX you can use it like so:

```tsx
<Link to="/about">About</Link>
```

This will create a link that will navigate to the `/about` route.

More information on the `Link` component can be found in the [Link documentation](https://tanstack.com/router/v1/docs/framework/react/api/router/linkComponent).

### Using A Layout

In the File Based Routing setup the layout is located in `src/routes/__root.tsx`. Anything you add to the root route will appear in all the routes. The route content will appear in the JSX where you render `{children}` in the `shellComponent`.

Here is an example layout that includes a header:

```tsx
import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'My App' },
    ],
  }),
  shellComponent: ({ children }) => (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <header>
          <nav>
            <Link to="/">Home</Link>
            <Link to="/about">About</Link>
          </nav>
        </header>
        {children}
        <Scripts />
      </body>
    </html>
  ),
})
```

More information on layouts can be found in the [Layouts documentation](https://tanstack.com/router/latest/docs/framework/react/guide/routing-concepts#layouts).

## Server Functions

TanStack Start provides server functions that allow you to write server-side code that seamlessly integrates with your client components.

```tsx
import { createServerFn } from '@tanstack/react-start'

const getServerTime = createServerFn({
  method: 'GET',
}).handler(async () => {
  return new Date().toISOString()
})

// Use in a component
function MyComponent() {
  const [time, setTime] = useState('')
  
  useEffect(() => {
    getServerTime().then(setTime)
  }, [])
  
  return <div>Server time: {time}</div>
}
```

## API Routes

You can create API routes by using the `server` property in your route definitions:

```tsx
import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'

export const Route = createFileRoute('/api/hello')({
  server: {
    handlers: {
      GET: () => json({ message: 'Hello, World!' }),
    },
  },
})
```

## Data Fetching

There are multiple ways to fetch data in your application. You can use TanStack Query to fetch data from a server. But you can also use the `loader` functionality built into TanStack Router to load the data for a route before it's rendered.

For example:

```tsx
import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/people')({
  loader: async () => {
    const response = await fetch('https://swapi.dev/api/people')
    return response.json()
  },
  component: PeopleComponent,
})

function PeopleComponent() {
  const data = Route.useLoaderData()
  return (
    <ul>
      {data.results.map((person) => (
        <li key={person.name}>{person.name}</li>
      ))}
    </ul>
  )
}
```

Loaders simplify your data fetching logic dramatically. Check out more information in the [Loader documentation](https://tanstack.com/router/latest/docs/framework/react/guide/data-loading#loader-parameters).


# Demo files

Files prefixed with `demo` can be safely deleted. They are there to provide a starting point for you to play around with the features you've installed.


# Learn More

You can learn more about all of the offerings from TanStack in the [TanStack documentation](https://tanstack.com).

For TanStack Start specific documentation, visit [TanStack Start](https://tanstack.com/start).

---

# Workspace Tabs & Embedded Browser (`features/browser`)

The web app integrates with `@mindspace/desktop` to provide a vertical multi-tab browsing experience inside the workspace sidebar:

- **Vertical Open Tabs (`OpenTabsSection`)**:
  - Located at the top of the sidebar panel (`ActiveFolderPanel`).
  - Supports scratchpad tabs for ad-hoc web research without requiring upfront folder placement.
  - Supports `@dnd-kit/sortable` reordering and drag-and-drop promotion into any folder.
- **Unified Saved Link Routing**:
  - Clicking any saved URL resource opens or focuses it in `OPEN TABS` with automatic de-duplication.
  - Context menus on both tabs and resources provide `Inactivate tab` and `Inactivate other tabs`.
- **Memory Hibernation (`isHibernated`)**:
  - Inactive tabs display the `🌙 idle` indicator and release their native Electron `WebContentsView` memory.
  - Background tabs and saved URL resources initialize in the `idle` state by default on startup.
- **Key Files**:
  - `src/features/browser/hooks/useWorkspaceTabs.ts`: Tab state management, persistence in `tabsStorage`, and IPC event bindings.
  - `src/features/browser/components/EmbeddedBrowserView.tsx`: Host container bridging DOM bounds to Electron's native `WebContentsView`.
  - `src/features/navigation/components/SortableSidebarTabItem.tsx`: Renderable vertical tab item with close button, favicon, and idle badges.

---

# Offline-First Data Layer & Synchronization (`lib/repository` & `features/sync`)

The web frontend operates seamlessly across both standard web browsers and the Electron desktop shell:

- **Unified Repository Layer (`src/lib/repository/`)**:
  - `DataRepository` abstraction defining unified async contracts for workspaces, folders (nodes), and resources.
  - `desktopRepository`: When running inside Electron (`window.mindSpaceDesktop?.isDesktop`), queries and mutations run directly against local SQLite via IPC in <5ms, writing to `sync_outbox` for background syncing.
  - `httpRepository`: When running in a standard browser, communicates with the Fastify backend via Ky HTTP requests.
- **Universal Media Resolver (`src/lib/media.ts`)**:
  - `resolveMediaUrl(resource)`: Maps image resources to the privileged `saveme-media://${resource.objectId}` protocol in desktop mode for instant disk streaming, or `/api/v1/resources/${resource.id}/file` in web mode.
- **Live Sync Status (`src/features/sync/`)**:
  - `useSyncStatus`: Custom hook tracking connection state, outbox count, and sync passes.
  - `SyncStatusPill`: Reactive badge in the top navigation bar (🟢 Saved locally, 🟡 Pending, 🟠 Syncing, ⚪ Offline, 🔴 Sync error) with an interactive popover and manual "Sync Now" trigger.

