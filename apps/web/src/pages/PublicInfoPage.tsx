import { Link } from "react-router-dom";
import { Card, PageHeader, ResponsiveContainer } from "../components/ui";

interface PublicInfoPageProps {
  eyebrow: string;
  title: string;
  description: string;
  items: readonly { heading: string; body: string }[];
}

export function PublicInfoPage({ eyebrow, title, description, items }: PublicInfoPageProps) {
  return (
    <div className="subpage-wrap">
      <ResponsiveContainer size="narrow">
        <PageHeader
          eyebrow={eyebrow}
          title={title}
          description={description}
          actions={
            <Link to="/" className="btn btn--secondary">
              Back to home
            </Link>
          }
        />

        <div className="stack">
          {items.map((item) => (
            <Card key={item.heading} title={item.heading}>
              <p className="comparison-item__desc" style={{ lineHeight: 1.6 }}>
                {item.body}
              </p>
            </Card>
          ))}
        </div>
      </ResponsiveContainer>
    </div>
  );
}
