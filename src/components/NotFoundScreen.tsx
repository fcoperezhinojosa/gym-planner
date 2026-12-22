import { Empty, LinkButton } from "./ui";

export function NotFoundScreen() {
  return (
    <Empty title="No encontrado">
      <p>Esta página no existe o se ha borrado.</p>
      <LinkButton href="/" className="mt-4">
        Ir al inicio
      </LinkButton>
    </Empty>
  );
}
