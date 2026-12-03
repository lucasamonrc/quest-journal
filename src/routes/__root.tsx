/// <reference types="vite/client" />
import { QueryClientProvider } from "@tanstack/react-query";
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import appCss from "../styles.css?url";
import { Shell } from "../ui/components/Shell";
import { makeQueryClient } from "../ui/logic/queries";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "color-scheme", content: "light dark" },
      { title: "Quest Journal" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    ],
  }),
  shellComponent: RootDocument,
  component: Root,
  notFoundComponent: () => (
    <div className="py-10">
      <p>No such page.</p>
      <Link to="/" className="mt-2 inline-block text-sm text-accent hover:underline">
        Go to this week →
      </Link>
    </div>
  ),
});

function Root() {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <Shell>
        <Outlet />
      </Shell>
    </QueryClientProvider>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body className="bg-paper text-ink antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  );
}
