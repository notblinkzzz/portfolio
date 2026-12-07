import { ArrowUpRightIcon } from "@/components/Icon";
import { ImageViewer } from "@/components/ImageViewer";

interface CertificationViewerProps {
  title: string;
  image: { src: string; width: number; height: number; alt: string };
}

/** Certificate thumbnail that opens the full certificate in the shared in-page image viewer. */
export function CertificationViewer({ title, image }: CertificationViewerProps) {
  return (
    <ImageViewer
      title={title}
      image={image}
      triggerLabel={`View certificate: ${title}`}
      triggerClassName="cert-thumb"
      thumbSizes="(max-width: 900px) 92vw, 160px"
      hint={<span className="cert-thumb-hint" aria-hidden="true">View <ArrowUpRightIcon /></span>}
    />
  );
}
