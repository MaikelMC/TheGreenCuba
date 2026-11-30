import { cn } from "@/lib/utils";

type Tag = "h1" | "h2" | "h3" | "p" | "span" | "div";

/**
 * Un título de sección, estático y de servidor.
 *
 * Misma forma que `Reveal` —texto, frase de acento y etiqueta— pero sin
 * animación ni JavaScript. La entrada palabra a palabra se reserva para los
 * dos héroes y el cierre: repetida en cada sección dejaba de decir nada y
 * eran catorce islas de cliente para una página que tiene que pesar poco.
 * El acento usa la misma clase (`lv-accent-word`) y su versión oscura.
 */
export function Titulo({
  text,
  accent,
  as: Tag = "h2",
  className,
}: {
  text: string;
  accent?: string;
  as?: Tag;
  className?: string;
}) {
  const i = accent ? text.toLowerCase().indexOf(accent.toLowerCase()) : -1;
  return (
    <Tag className={cn(className)}>
      {i < 0 ? (
        text
      ) : (
        <>
          {text.slice(0, i)}
          <span className="lv-accent-word">{text.slice(i, i + accent!.length)}</span>
          {text.slice(i + accent!.length)}
        </>
      )}
    </Tag>
  );
}
