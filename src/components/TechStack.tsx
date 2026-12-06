import type { SkillGroup } from "@/types/content";

interface TechStackProps {
  groups: SkillGroup[];
  variant: "band" | "list";
}

export function TechStack({ groups, variant }: TechStackProps) {
  return (
    <dl className="tech-stack" data-variant={variant}>
      {groups.map((group, index) => (
        <div
          key={group.label}
          className="tech-stack-row"
          data-reveal="copy"
          data-reveal-delay={String(Math.min(index, 3))}
        >
          <dt>{group.label}</dt>
          <dd>
            <ul>
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </dd>
        </div>
      ))}
    </dl>
  );
}
