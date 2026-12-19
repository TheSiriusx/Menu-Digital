// El menú comparte la tipografía de Pidelo y conserva la paleta del local en tema claro.
export default function LayoutMenu({ children }: LayoutProps<"/[slug]">) {
  return <div className="tema-menu light flex flex-1 flex-col">{children}</div>;
}
