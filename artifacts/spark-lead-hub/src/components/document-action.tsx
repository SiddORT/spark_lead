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
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<{
    href: string;
    image: boolean;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  useEffect(() => {
    if (!preview) return;
    dialog.current?.showModal();
    return () => URL.revokeObjectURL(preview.href);
  }, [preview]);
  async function open() {
    setBusy(true);
    const controller = (pending.current = new AbortController());
    try {
      if (!url.startsWith(`${import.meta.env.BASE_URL}api/storage/objects/`))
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
        setPreview({ href, image: type.startsWith("image/") });
      } else {
        const link = document.createElement("a");
        link.href = href;
        link.download = name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(href), 60000);
      }
    } catch {
      if (!controller.signal.aborted)
        toast.error(
          "Unable to open this document. It may have been removed or access has changed.",
        );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        {...props}
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={open}
      >
        {children}
      </button>
      {preview &&
        createPortal(
          <dialog
            className="doc-preview"
            ref={dialog}
            onClose={() => setPreview(null)}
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
            {preview.image ? (
              <img src={preview.href} alt={name} />
            ) : (
              <object
                data={preview.href}
                type={
                  name.toLowerCase().endsWith(".pdf")
                    ? "application/pdf"
                    : "text/plain"
                }
                aria-label={name}
              >
                Preview unavailable in this browser. Use Download to open the
                file.
              </object>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}
