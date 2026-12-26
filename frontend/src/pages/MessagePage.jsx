/** A full page with one message and one way forward. Used for errors and missing pages. */
export function MessagePage({ title, children, action }) {
  return (
    <main className="mx-auto w-full max-w-md px-5 py-12 sm:py-20">
      <title>{`${title}, Chatterly`}</title>
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="mt-2 text-muted">{children}</div>
      <div className="mt-6">{action}</div>
    </main>
  );
}
