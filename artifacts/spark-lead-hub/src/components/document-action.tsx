import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "./auth-provider";

type Props = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  url: string;
  name: string;
  download?: boolean;
};
export function DocumentAction({
  url,
  name,
  download,
  children,
  ...props
}: Props) {
  const { token } = useAuth();
  const [manual, setManual] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    href: string;
    type: string;
  } | null>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  const fallback = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    pending.current?.abort();
    fallback.current?.();
  }, []);
  useEffect(() => {
    if (!preview) return;
    dialog.current?.showModal();
    return () => URL.revokeObjectURL(preview.href);
  }, [preview]);
  async function open() {
    fallback.current?.();
    setManual("");
    setBusy(true);
    const notice = toast.loading(download ? "Preparing download…" : "Opening document…");
    const controller = (pending.current = new AbortController());
    try {
      if (!url.startsWith(`${import.meta.env.BASE_URL}api/storage/objects/`) && !(url.startsWith(`${import.meta.env.BASE_URL}api/projects/`) && /projects\/[a-f0-9-]{36}\/documents\/[a-f0-9-]{36}$/.test(url)))
        throw Error();
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
        redirect: "error",
        signal: controller.signal,
      });
      if (!res.ok) throw Error();
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      const href = URL.createObjectURL(blob);
      const type = blob.type.split(";")[0];
      if (
        !download &&
        /^(application\/pdf|image\/(png|jpeg|webp|gif)|text\/plain)$/.test(type)
      ) {
        setPreview({ href, type });
      } else {
        const link = document.createElement("a");
        link.href = href;
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        // A browser can silently block an automatic download after an async fetch.
        // Offer an explicit user gesture without opening a public storage URL.
        const feedback = toast.info("Download requested", {
          duration: 15000,
          description: <a href={href} download={name} style={{textDecoration: "underline", overflowWrap: "anywhere"}}>
            Didn’t start? Save {name} directly
          </a>,
        });
        fallback.current = () => {
          toast.dismiss(feedback);
          URL.revokeObjectURL(href);
          fallback.current = null;
        };
        requestAnimationFrame(() => opener.current?.focus({preventScroll:true}));
        if(opener.current?.closest(".pj-panel"))setManual(href);
        const timer=setTimeout(()=>{setManual('');fallback.current?.()},60000);
        const cleanup=fallback.current;
        fallback.current=()=>{clearTimeout(timer);cleanup()};
      }
    } catch {
      if (!controller.signal.aborted)
        toast.error(
          "Unable to open this document. It may have been removed or access has changed.",
        );
    } finally {
      toast.dismiss(notice);
      setBusy(false);
    }
  }
  return (
    <>
      <button
        {...props}
        ref={opener}
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={open}
      >
        {busy ? (download ? "Preparing…" : "Opening…") : children}
      </button>
      {manual&&<a className="pj-link" href={manual} download={name}>Save {name} directly</a>}
      {preview &&
        createPortal(
          <dialog
            className="doc-preview"
            ref={dialog}
            onClose={() => { setPreview(null); opener.current?.focus({preventScroll:true}); }}
            aria-label={name}
          >
            <header>
              <strong>{name}</strong>
              <a
                className="btn btn-secondary"
                href={preview.href}
                download={name}
              >
                <Download size={16} />
                Download
              </a>
              <button
                className="btn btn-ghost"
                aria-label="Close preview"
                onClick={() => dialog.current?.close()}
              >
                <X size={18} />
              </button>
            </header>
            {preview.type.startsWith("image/") ? (
              <img src={preview.href} alt={name} />
            ) : (
              <object
                data={preview.href}
                type={preview.type}
                aria-label={name}
              >
                Preview unavailable in this browser. Use Download to open the
                file.
              </object>
            )}
          </dialog>,
          opener.current?.closest(".pj-panel") ?? document.body,
        )}
    </>
  );
}
