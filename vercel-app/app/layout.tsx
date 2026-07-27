export const metadata = {
  title: "Árbol genealógico de videojuegos",
  description: "Genealogía histórica de los videojuegos y sus orígenes analógicos",
};

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
