-- MILO'S 3D — caja de la feria (D1 "milos3d-caja", binding CAJA)
-- Aplicar:  npx wrangler d1 execute milos3d-caja --remote --file caja.sql
CREATE TABLE IF NOT EXISTS ventas (
  id          TEXT PRIMARY KEY,      -- folio único (ej. 12-034-k3p9): también es el folio que ve Mercado Pago
  folio       TEXT,                  -- el que ve el cliente (12-034)
  creado      TEXT NOT NULL,
  origen      TEXT,                  -- pantalla | caja
  pantalla    TEXT,                  -- armar, disenar, catalogo, logo, cotizar, panel…
  titulo      TEXT,
  lineas      TEXT,                  -- JSON: renglones del pedido
  total       REAL NOT NULL,
  metodo      TEXT,                  -- terminal | qr | efectivo | transferencia | declarado
  estado      TEXT NOT NULL,         -- pendiente | pagado | cancelado
  pagado      TEXT,                  -- cuándo se pagó (manda en el inventario)
  operacion   TEXT,
  cobro       TEXT,                  -- quién cobró
  nota        TEXT,
  bajo_pedido INTEGER DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ventas_creado ON ventas (creado);
CREATE INDEX IF NOT EXISTS ventas_pagado ON ventas (estado, pagado);

CREATE TABLE IF NOT EXISTS venta_items (
  venta  TEXT NOT NULL,
  clave  TEXT NOT NULL,              -- base|Rosa pastel|Inicio · lc|A|Blanco/Negro · ll|A|Blanco/Morado · charm|corazon · cat|renos …
  n      INTEGER NOT NULL,
  nombre TEXT,
  precio REAL
);
CREATE INDEX IF NOT EXISTS items_venta ON venta_items (venta);

CREATE TABLE IF NOT EXISTS movimientos (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  creado   TEXT NOT NULL,
  tipo     TEXT NOT NULL,            -- egreso | ingreso
  concepto TEXT NOT NULL,
  monto    REAL NOT NULL,
  metodo   TEXT,                     -- efectivo | transferencia | tarjeta
  quien    TEXT,
  nota     TEXT,
  borrado  TEXT
);
CREATE INDEX IF NOT EXISTS mov_creado ON movimientos (creado);
