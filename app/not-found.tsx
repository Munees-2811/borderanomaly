import { ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";

export default function NotFound() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center px-5 py-32 text-center">
      <p className="eyebrow">404 · Signal lost</p>
      <h1 className="mt-4 text-4xl font-semibold tracking-tight">This feed doesn&rsquo;t exist</h1>
      <p className="mt-4 text-fg-muted">The page you are looking for has moved or never existed.</p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/">Back to overview</ButtonLink>
        <ButtonLink href="/lab" variant="secondary">
          Open Analysis Lab
          <Icon name="arrowRight" className="size-4" />
        </ButtonLink>
      </div>
    </section>
  );
}
