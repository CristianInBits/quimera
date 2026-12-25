# Quimera

App para apuntar entrenamientos de gimnasio, hyrox, calistenia, carrera y natación, en iPhone y en Android.

Está en construcción. Se hace con Expo y React Native en TypeScript, y los datos se guardan en el móvil de cada persona: no hay servidor ni cuentas. La copia de seguridad del móvil, la de Google en Android y la de iCloud en el iPhone, puede guardarlos también, como explica el documento de [las copias](docs/copias.md).

## Cómo arrancarla

Node va en un entorno de [micromamba](https://mamba.readthedocs.io/) dentro del proyecto, en `.entorno/`, que no se sube:

```bash
micromamba create -y -p ./.entorno -c conda-forge nodejs=26
micromamba activate ./.entorno
npm install
npm start
```

En Windows, `scripts\arrancar.cmd` hace lo mismo que `npm start` sin activar nada: pone delante el Node de `.entorno/`.

Al arrancar sale un código QR: se escanea con Expo Go en el móvil, conectado a la misma wifi que el ordenador. Si en el ordenador no hay una sesión de Expo, la terminal pregunta en inglés, cada vez que Expo Go pide la app, si se quiere iniciar, y el móvil espera a que se conteste: con «Proceed anonymously» se abre sin cuenta. Para que no pregunte, basta iniciar sesión con cualquier cuenta de Expo, con `npx expo login`.

Las comprobaciones son `npm test`, `npm run lint` y `npm run tipos`.

## Cómo compilarla

Para llevarla en el móvil sin Expo Go ni el ordenador, se compila en los servidores de Expo con [Expo Build](https://docs.expo.dev/build/introduction/), que antes se llamaba EAS Build, y una cuenta de Expo, que puede ser gratuita. El perfil `interna` de `eas.json` hace un APK de Android, que se instala en el móvil desde un enlace:

```bash
npm install --global eas-cli
eas login
eas build --platform android --profile interna
```

Con el entorno activado, `eas-cli` queda dentro de `.entorno/`. El identificador de `extra.eas.projectId`, en `app.json`, es el del proyecto de Expo de este repositorio: para compilarla con otra cuenta hay que quitarlo y crear otro proyecto con `eas init`.

## Documentación

- [Las copias de los datos](docs/copias.md): qué lleva una copia, cómo se hace, cuándo la recuerda Inicio y todo lo que puede pasar al importarla, y la pantalla de rescate, que sale si la base no se puede abrir o preparar.

## Privacidad del repositorio

El repositorio es público, así que nada privado puede entrar en él. Al clonarlo hay que activar las comprobaciones que corren antes de cada commit y de cada subida:

```bash
git config core.hooksPath .githooks
```

Rechazan el commit si lleva ficheros de herramientas locales, de la carpeta `privado/` o de la de las capturas del móvil, claves o credenciales, correos que no sean de ejemplo, rutas de una carpeta personal o alguno de los datos personales que cada uno apunta en `privado/palabras-prohibidas.txt`, que no se sube. Para revisar todo el repositorio y su historia de una vez:

```bash
sh scripts/comprobar-privacidad.sh --todo
```
