# Monopoly LAN

Juego de propiedades multijugador **para red local, sin internet**. Un servidor Node.js guarda la partida y aplica las reglas; cada jugador entra desde el navegador de su teléfono o PC con `http://IP-del-servidor:3000`.

Es la migración a JavaScript del juego de escritorio en Python [jayanthh71/monopoly](https://github.com/jayanthh71/monopoly) (Tkinter, licencia MIT), con **gráficos 3D nuevos hechos con Three.js** y las mismas mecánicas de juego.

![Partida en escritorio](docs/captura-escritorio.png)

## Qué trae

- **Tablero 3D** (Three.js, servido desde `node_modules`: nada se descarga de internet):
  - tablero dibujado por código a alta resolución (4096 px en PC, 2048 en móvil), con canto de madera y mesa de fieltro;
  - fichas metálicas con la insignia pixel‑art de las fichas originales, que avanzan casilla a casilla saltando;
  - dados 3D que ruedan y caen con el resultado que decide el servidor;
  - marcadores del color del dueño en cada propiedad comprada, confeti al comprar y al ganar;
  - mazos de Suerte y Arca Comunal en el centro y cartas que se dan la vuelta al sacarlas;
  - cámara orbitable (arrastrar / pellizcar) y tres vistas: perspectiva, cenital y seguir ficha.
- **Interfaz adaptable a móvil**, sonidos sintetizados (sin archivos), ficha de propiedad al tocar una casilla.
- **Tablero 2D de respaldo** con la imagen original para equipos sin WebGL.
- **Salas de 2 a 4 jugadores**, con PC opcional, código de 4 letras y lista de salas abiertas en la red.
- **Reconexión**: si se corta el WiFi o se recarga la página, vuelves a tu puesto.
- **Guardado automático** en `data/saves/` después de cada acción: la partida sobrevive a reiniciar el servidor.

## Reglas (las del juego original)

1.500 $ iniciales · +200 $ al pasar o caer en la Salida · comprar la casilla libre si te alcanza · alquiler por grupo de color (1 propiedad = mitad del precio, 2 = precio, 3 = doble) · estaciones 75/100/125/150 · servicios 4× o 10× los dados · impuestos 200 y 100 · "Ve a la cárcel" lleva a la Cárcel con multa de 50 $ · cartas de cobrar, pagar, pagar a todos y avanzar a la Salida · la PC compra con probabilidad 4/5 · la partida termina con la primera bancarrota y gana el mayor patrimonio.

Errores del original que se corrigieron (sin cambiar las reglas):

- el patrimonio final suma el **precio** de las propiedades, no su alquiler;
- la carta "Paga $50 a cada jugador" cobra 50 $ por rival, no 150 $ fijos;
- ya no depende de Windows, MySQL ni `eval()`.

## Jugar en tu red local

Requisito: [Node.js](https://nodejs.org) 20 o superior (recomendado 22 LTS).

```bash
npm install
```

```bash
npm start
```

El servidor muestra las direcciones para conectarse, por ejemplo `http://192.168.1.10:3000`. Ábrela desde cualquier teléfono o PC del mismo WiFi.

- Abre el puerto TCP 3000 en el cortafuegos del servidor. En Windows (como administrador):

  ```bash
  netsh advfirewall firewall add rule name="Monopoly" dir=in action=allow protocol=TCP localport=3000
  ```

  En Linux:

  ```bash
  sudo ufw allow 3000/tcp
  ```

- Si los teléfonos no llegan al servidor, revisa el "aislamiento de clientes" del router o punto de acceso.
- Otro puerto: `PORT=8080 npm start` (en Windows PowerShell: `$env:PORT=8080; npm start`).

### Instalar en un equipo sin internet

En una PC **con** internet, una sola vez:

```bash
npm install
```

```bash
npm run pack
```

Eso crea `monopoly-lan-offline.zip` (Windows) o `monopoly-lan-offline.tar.gz` (Linux/macOS) con `node_modules` incluido. Las dependencias son JavaScript puro, así que el paquete sirve en cualquier sistema. Cópialo por USB al servidor junto con el instalador de Node.js, descomprímelo y ejecuta `node server.js`.

### Arranque automático (Linux, systemd)

`/etc/systemd/system/monopoly.service`:

```ini
[Unit]
Description=Monopoly LAN
After=network.target

[Service]
WorkingDirectory=/opt/monopoly-lan
ExecStart=/usr/bin/node server.js
Restart=always
User=monopoly

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now monopoly
```

En Windows: Programador de tareas → tarea "al iniciar el sistema" que ejecute `node server.js` en la carpeta del proyecto.

## Probarlo en Render

El repositorio incluye `render.yaml`:

1. En [render.com](https://render.com): **New → Blueprint** y elige este repositorio (o **New → Web Service** con *Build* `npm ci` y *Start* `node server.js`).
2. Render asigna el puerto por la variable `PORT`, que el servidor ya usa. La comprobación de salud está en `/healthz`.

En el plan gratuito el servicio se duerme tras unos minutos sin uso (tarda ~1 min en despertar) y el disco no es permanente: las partidas guardadas se pierden cuando Render reinicia el servicio. Para jugar de verdad, usa la red local.

## Desarrollo

```bash
npm test
```

Ejecuta las pruebas del motor de reglas (`node:test`, sin dependencias extra).

```
server.js              Express + Socket.IO, muestra las IP al arrancar
data/board.json        40 casillas (generado de original/*.csv con npm run convert)
data/cards.json        cartas de Suerte y Arca Comunal
src/game/              reglas puras, sin red: state.js, rules.js, bot.js, dice.js
src/rooms.js           salas, reconexión y guardado
src/sockets.js         eventos Socket.IO → reglas → estado a todos; turnos de la PC
src/storage.js         partidas en data/saves/*.json (escritura atómica)
public/js/board3d.js   escena Three.js
public/js/textures.js  tablero, dados e insignias dibujados en canvas
public/js/main.js      lobby, interfaz y animación de los eventos
public/js/board2d.js   tablero 2D de respaldo sin WebGL
```

El servidor es la única fuente de verdad: tira los dados, valida cada acción y envía el estado completo con la lista de eventos (`roll`, `move`, `pay`, `buy`, `card`…) que el navegador anima.

## Licencia y marca

Código bajo licencia MIT (ver `LICENSE`; el aviso del proyecto original está en `LICENSE.original`). Las imágenes de fichas, el tablero 2D de respaldo y las fuentes vienen del repositorio original.

"Monopoly" es una marca registrada de Hasbro. Este proyecto no tiene relación con Hasbro; para ofrecerlo fuera de casa conviene cambiar el nombre, el tablero y las fichas por unos propios.
