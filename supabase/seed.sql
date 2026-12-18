-- Carga inicial: copia el catálogo actual de assets/data/products.json
insert into public.dulces_categorias (id, nombre, orden) values
  ('alfajores', 'Alfajores', 1),
  ('donitas', 'Mini donitas', 2),
  ('regalos', 'Cajas de regalo', 3),
  ('snacks', 'Frutos secos y gomitas', 4)
on conflict (id) do nothing;

insert into public.dulces_productos (id, nombre, categoria, descripcion, imagen, alt, etiqueta, precio, destacado, orden) values
  ('alfajores-mensaje', 'Alfajores con mensaje', 'alfajores', 'Bañados en chocolate y escritos a mano: nombres, fechas o un “te amo” para quien quieras sorprender.', 'assets/img/web/alfajores-mensaje.webp', 'Alfajores bañados en chocolate con la frase Feliz día Papito, te amamos escrita a mano', 'Más pedido', null, true, 1),
  ('caja-cumpleanos', 'Caja de cumpleaños', 'alfajores', 'Caja de alfajores con “Feliz cumpleaños” y dedicatoria, decorada con los colores que elijas.', 'assets/img/web/caja-cumpleanos.webp', 'Caja de alfajores con las palabras Feliz cumpleaños y Te amo escritas en chocolate', 'Personalizable', null, true, 2),
  ('caja-alfajores', 'Caja de alfajores personalizada', 'alfajores', 'Seis alfajores bañados con mensajes, corazones y detalles a tu gusto. Ideal para aniversarios.', 'assets/img/web/caja-alfajores.webp', 'Caja con seis alfajores bañados en chocolate con mensajes y corazones rojos', null, null, false, 3),
  ('donitas-frambuesa', 'Donitas de frambuesa y vainilla', 'donitas', 'Glaseado rojo de frambuesa y blanco de vainilla, con sprinkles. Las favoritas para cumpleaños.', 'assets/img/web/donitas-frambuesa.webp', 'Mini donitas glaseadas de frambuesa y vainilla con sprinkles', 'Favorita', null, true, 4),
  ('donitas-zebra', 'Donitas zebra', 'donitas', 'Chocolate negro y blanco a rayas, con sprinkles de chocolate.', 'assets/img/web/donitas-zebra.webp', 'Mini donitas bañadas en chocolate negro y blanco con rayas', null, null, false, 5),
  ('donitas-confites', 'Donitas con confites y corazones', 'donitas', 'Baño de chocolate con confites de colores y corazones de azúcar. Encantan a los niños.', 'assets/img/web/donitas-confites.webp', 'Mini donitas bañadas en chocolate con confites de colores y corazones de azúcar', null, null, true, 6),
  ('donitas-sprinkles', 'Bandeja mixta de donitas', 'donitas', 'Chocolate con sprinkles de colores y chocolate con azúcar flor, en una misma bandeja.', 'assets/img/web/donitas-sprinkles.webp', 'Bandeja con mini donitas de chocolate con sprinkles de colores y azúcar flor', null, null, false, 7),
  ('donitas-chocolate', 'Donitas con topping de chocolate', 'donitas', 'Glaseado de frambuesa o manjar, coronadas con crema de chocolate y avellanas.', 'assets/img/web/donitas-chocolate.webp', 'Mini donitas con glaseado de frambuesa y manjar coronadas con crema de chocolate', null, null, false, 8),
  ('donitas-azucar', 'Donitas de chocolate y azúcar flor', 'donitas', 'Baño de chocolate con azúcar flor, para quienes prefieren algo más simple.', 'assets/img/web/donitas-azucar.webp', 'Mini donitas bañadas en chocolate espolvoreadas con azúcar flor', null, null, false, 9),
  ('caja-regalo', 'Caja de regalo con cinta', 'regalos', 'Tus dulces favoritos en caja con ventana y cinta roja, lista para entregar.', 'assets/img/web/caja-regalo.webp', 'Caja de regalo con ventana y moño rojo con dulces en su interior', 'Para regalar', null, true, 10),
  ('caja-regalo-mini', 'Caja “Te quiero”', 'regalos', 'Formato pequeño con cinta y sticker, perfecto como detalle o sorpresa.', 'assets/img/web/caja-regalo-2.webp', 'Caja pequeña de dulces con moño rojo y sticker Te quiero', null, null, false, 11),
  ('snacks', 'Frutos secos y gomitas', 'snacks', 'Maní confitado, frutos secos garapiñados y gomitas en vasitos. Para cumpleaños y colaciones.', 'assets/img/web/snacks.webp', 'Vasitos con maní confitado, frutos secos y gomitas de colores', null, null, true, 12)
on conflict (id) do nothing;

insert into public.dulces_ajustes (clave, valor) values ('min_dias', '3') on conflict (clave) do nothing;
