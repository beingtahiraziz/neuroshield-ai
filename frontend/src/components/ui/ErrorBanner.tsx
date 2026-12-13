/** Honest error banner — shows the backend's own words (or the client's
 *  translation of the HTTP status), never a made-up explanation. */
export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="banner" role="alert">
      {message}
    </div>
  );
}
