import { ArrowUpRightIcon } from "@/components/Icon";
import { ImageViewer } from "@/components/ImageViewer";

interface CertificationViewerProps {
  title: string;
  image: { src: string; width: number; height: number; alt: string };
}

/** "View ↗" button that opens the full certificate in the shared in-page image viewer. */
export function CertificationViewer({ title, image }: CertificationViewerProps) {
  return (
    <ImageViewer
      title={title}
      image={image}
      triggerLabel={`View certificate: ${title}`}
      triggerClassName="cert-view"
      trigger={<span aria-hidden="true">View <ArrowUpRightIcon /></span>}
    />
  );
}
