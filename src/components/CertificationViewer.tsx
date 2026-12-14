import { ArrowUpRightIcon } from "@/components/Icon";
import { ImageViewer } from "@/components/ImageViewer";

interface CertificationViewerProps {
  title: string;
  image: { src: string; width: number; height: number; alt: string };
}

/** Opens the full certificate in the shared in-page image viewer. Shown as a small arrow; its hit area
 * covers the whole certificate row (see .cert-item in globals.css). */
export function CertificationViewer({ title, image }: CertificationViewerProps) {
  return (
    <ImageViewer
      title={title}
      image={image}
      triggerLabel={`View certificate: ${title}`}
      triggerClassName="cert-view"
      trigger={<ArrowUpRightIcon />}
    />
  );
}
