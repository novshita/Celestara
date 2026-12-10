/**
 * The Journal's picture: two hands holding a galaxy. The painting is split into layers (see
 * design/prepare_hands.mjs): the hands and stars stay still, and the whole galaxy, shown through a
 * mask that leaves out the fingers and palm in front of it, turns slowly clockwise about its own
 * centre. Decoration only, so it is hidden from assistive technology; with reduced motion nothing
 * moves. While a sign-in is under way (`open`) it turns faster.
 */
export function HandsArt({ open }: { open: boolean }) {
  return (
    <div className="ac-dwrap ac-hands" aria-hidden="true">
      <div className={`ac-art${open ? " ac-open" : ""}`} data-testid="art">
        {/* eslint-disable-next-line @next/next/no-img-element -- fixed decorative painting */}
        <img src="/account/hands.webp" alt="" width={1470} height={1176} />
        <div className="ac-gal">
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed decorative painting */}
          <img src="/account/galaxy.webp" alt="" width={1470} height={1176} />
        </div>
        <span className="ac-dcap">{open ? "Opening" : "Your sky, in your words"}</span>
      </div>
    </div>
  );
}
