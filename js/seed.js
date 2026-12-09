/* ==========================================================================
   KnowSpace — Rich Default Spanish Subjects, Notes, Decks & Quizzes (V4)
   ========================================================================== */

(function (global) {
  const COVER_GRADIENTS = [
    { id: "violet", label: "Violeta", value: "linear-gradient(135deg, #6c5ce7 0%, #3b82f6 100%)", solid: "#6c5ce7" },
    { id: "emerald", label: "Esmeralda", value: "linear-gradient(135deg, #10b981 0%, #0d9488 100%)", solid: "#10b981" },
    { id: "amber", label: "Ámbar", value: "linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)", solid: "#f59e0b" },
    { id: "rose", label: "Rosa", value: "linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)", solid: "#ec4899" },
    { id: "cyan", label: "Cian", value: "linear-gradient(135deg, #06b6d4 0%, #3b82f6 100%)", solid: "#06b6d4" },
    { id: "slate", label: "Grafito", value: "linear-gradient(135deg, #334155 0%, #0f172a 100%)", solid: "#334155" },
  ];

  function createSeedData() {
    const now = Date.now();
    const day = 86400000;

    const subjects = [
      { id: "subj-bio", name: "Biología", color: "#10b981" },
      { id: "subj-mat", name: "Matemáticas", color: "#5b4cff" },
      { id: "subj-his", name: "Historia", color: "#f59e0b" },
      { id: "subj-fis", name: "Física", color: "#06b6d4" },
      { id: "subj-qui", name: "Química", color: "#14b8a6" },
      { id: "subj-lit", name: "Literatura", color: "#e11d48" },
      { id: "subj-geo", name: "Geografía", color: "#22c55e" },
      { id: "subj-fil", name: "Filosofía", color: "#a855f7" },
      { id: "subj-eco", name: "Economía", color: "#eab308" },
      { id: "subj-ing", name: "Inglés", color: "#ec4899" },
      { id: "subj-prg", name: "Programación", color: "#8b5cf6" },
      { id: "subj-psi", name: "Psicología", color: "#3b82f6" },
    ];

    const folders = [
      { id: "fold-parcial", name: "Exámenes parciales", icon: "📌" },
      { id: "fold-resumenes", name: "Resúmenes rápidos", icon: "⚡" },
      { id: "fold-formulas", name: "Fórmulas clave", icon: "📐" },
      { id: "fold-ciencias", name: "Ciencias y Tecnología", icon: "🔬" },
      { id: "fold-humanidades", name: "Humanidades", icon: "🏛️" },
    ];

    const notes = [
      {
        id: "note-celula",
        title: "La Célula Eucariota y sus Orgánulos",
        subjectId: "subj-bio",
        folderId: "fold-parcial",
        summary: "Estructura celular, funciones de cada orgánulo y diferencias entre célula animal y vegetal.",
        tags: ["biología celular", "examen", "tema 2"],
        coverColor: "emerald",
        coverAttachmentId: null,
        favorite: true,
        attachments: [],
        createdAt: now - day * 4,
        updatedAt: now - day * 1,
        content: `## ¿Qué es una célula eucariota?
Es la unidad funcional de organismos complejos cuya característica principal es poseer un ==núcleo definido rodeado por membrana nuclear==, donde se aloja el ADN.

## Orgánulos principales
- **Núcleo**: contiene el material genético (ADN) y coordina todas las actividades celulares.
- **Mitocondria**: central energética de la célula; produce ATP mediante la respiración celular.
- **Ribosomas**: encargados de la síntesis de proteínas a partir del ARN mensajero.
- **Aparato de Golgi**: modifica, empaqueta y distribuye proteínas y lípidos en vesículas.
- **Lisosomas**: realizan la digestión celular gracias a sus enzimas hidrolíticas.
- **Retículo endoplasmático**: el rugoso sintetiza proteínas (tiene ribosomas) y el liso produce lípidos.

## Diferencias clave: Célula animal vs. vegetal
| Característica | Célula Animal | Célula Vegetal |
| --- | --- | --- |
| Pared celular | No tiene | Sí (de celulosa) |
| Cloroplastos | No tiene | Sí (fotosíntesis) |
| Vacuola | Pequeñas y varias | Una gran vacuola central |

> 💡 **Truco de memoria:** Mitocondria = *Motor* (energía ATP); Cloroplasto = *Cocina solar* (fotosíntesis).

## Preguntas rápidas de repaso
- ¿Cuál es el orgánulo que genera la mayor parte del ATP celular? :: La mitocondria, mediante la respiración celular.
- ¿De qué está formada la pared celular en las plantas? :: Principalmente de celulosa.`,
      },
      {
        id: "note-genetica",
        title: "ADN, Genética y Leyes de Mendel",
        subjectId: "subj-bio",
        folderId: "fold-ciencias",
        summary: "Estructura de doble hélice, bases nitrogenadas, genotipo vs. fenotipo y las 3 leyes de herencia.",
        tags: ["genética", "ADN", "Mendel"],
        coverColor: "emerald",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 3,
        updatedAt: now - day * 1 + 5000,
        content: `## Estructura del ADN
El ADN (ácido desoxirribonucleico) tiene forma de ==doble hélice formada por nucleótidos==. Sus bases nitrogenadas se emparejan siempre de forma complementaria:
- **Adenina (A) con Timina (T)**: unidas por dos puentes de hidrógeno.
- **Citosina (C) con Guanina (G)**: unidas por tres puentes de hidrógeno.

## Conceptos esenciales de genética
- **Genotipo**: conjunto de genes o alelos que posee un organismo (ej. \`AA\`, \`Aa\`, \`aa\`).
- **Fenotipo**: característica física observable que resulta del genotipo y el ambiente.
- **Alelo dominante**: se expresa siempre que esté presente al menos una copia (\`A\`).
- **Alelo recesivo**: solo se manifiesta cuando está en homocigosis (\`aa\`).

## Las 3 Leyes de Mendel
1. **Primera Ley (Uniformidad)**: al cruzar dos razas puras (\`AA x aa\`), toda la primera generación (\`F1\`) es híbrida e igual (\`Aa\`).
2. **Segunda Ley (Segregación)**: al cruzar dos híbridos (\`Aa x Aa\`), el carácter recesivo reaparece en proporción \`3:1\`.
3. **Tercera Ley (Transmisión independiente)**: distintos caracteres se heredan de forma independiente si están en cromosomas distintos.`,
      },
      {
        id: "note-derivadas",
        title: "Derivadas: Reglas Esenciales y Trucos",
        subjectId: "subj-mat",
        folderId: "fold-formulas",
        summary: "Tabla rápida de derivadas, regla de la cadena, producto y cociente con ejemplos resueltos.",
        tags: ["cálculo", "fórmulas", "derivadas"],
        coverColor: "violet",
        coverAttachmentId: null,
        favorite: true,
        attachments: [],
        createdAt: now - day * 6,
        updatedAt: now - day * 2,
        content: `## Interpretación geométrica
La derivada de una función \`f(x)\` en un punto representa ==la pendiente de la recta tangente== a la curva en ese punto (tasa de cambio instantánea).

## Reglas básicas imprescindibles
- **Derivada de una constante**: si \`f(x) = c\`, entonces \`f'(x) = 0\`.
- **Regla de la potencia**: si \`f(x) = x^n\`, entonces \`f'(x) = n · x^(n-1)\`.
- **Regla del producto**: \`(u · v)' = u'·v + u·v'\`.
- **Regla del cociente**: \`(u / v)' = (u'·v - u·v') / v^2\`.
- **Regla de la cadena**: \`[f(g(x))]' = f'(g(x)) · g'(x)\`.

## Derivadas trigonométricas y exponenciales
| Función | Derivada |
| --- | --- |
| \`sin(x)\` | \`cos(x)\` |
| \`cos(x)\` | \`-sin(x)\` |
| \`e^x\` | \`e^x\` |
| \`ln(x)\` | \`1 / x\` |`,
      },
      {
        id: "note-quimica-enlaces",
        title: "Enlaces Químicos y Tabla Periódica",
        subjectId: "subj-qui",
        folderId: "fold-ciencias",
        summary: "Diferencias entre enlace iónico, covalente y metálico, regla del octeto y electronegatividad.",
        tags: ["química", "enlaces", "átomos"],
        coverColor: "cyan",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 5,
        updatedAt: now - day * 2 + 12000,
        content: `## Regla del Octeto
Los átomos tienden a ganar, perder o compartir electrones para alcanzar ==8 electrones en su capa de valencia==, logrando la estabilidad de un gas noble.

## Tipos principales de enlaces
- **Enlace iónico**: ocurre entre un metal y un no metal mediante transferencia de electrones (ej. \`NaCl\`). Forma redes cristalinas con altos puntos de fusión.
- **Enlace covalente**: ocurre entre dos no metales que comparten pares de electrones (ej. \`H2O\`, \`CO2\`). Puede ser polar o apolar según la electronegatividad.
- **Enlace metálico**: cationes metálicos rodeados por una "nube" o mar de electrones deslocalizados; explica la conductividad eléctrica y maleabilidad.

## Propiedades periódicas clave
- **Electronegatividad**: tendencia de un átomo a atraer electrones; aumenta hacia arriba y a la derecha (el Flúor es el más electronegativo).
- **Radio atómico**: tamaño del átomo; aumenta hacia abajo y hacia la izquierda en la tabla periódica.

- ¿Qué tipo de enlace forma el cloruro de sodio (sal común)? :: Enlace iónico entre sodio (metal) y cloro (no metal).`,
      },
      {
        id: "note-rev-industrial",
        title: "La Revolución Industrial (1760–1840)",
        subjectId: "subj-his",
        folderId: "fold-resumenes",
        summary: "Por qué comenzó en Gran Bretaña, inventos clave, impacto social y transformaciones económicas.",
        tags: ["historia moderna", "siglo XVIII", "economía"],
        coverColor: "amber",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 8,
        updatedAt: now - day * 3,
        content: `## Origen y causas principales
La Primera Revolución Industrial comenzó en ==Gran Bretaña a mediados del siglo XVIII== debido a una combinación única de factores:

- **Revolución agrícola**: mejoras técnicas aumentaron la producción de alimentos y liberaron mano de obra hacia las ciudades.
- **Recursos naturales**: abundancia de carbón mineral y hierro, además de ríos navegables y puertos.
- **Capital y comercio**: imperio colonial que aportaba materias primas (algodón) y mercados de consumo.
- **Estabilidad política**: marco legal favorable a la inversión y a las patentes de inventos.

## Inventos que cambiaron el mundo
- **Máquina de vapor (James Watt, 1769)**: permitió mecanizar fábricas textiles, minas y luego el transporte.
- **Hiladora Spinning Jenny**: multiplicó la velocidad de producción textil.
- **Ferrocarril y barco de vapor**: redujeron drásticamente tiempos y costes de transporte.

## Consecuencias sociales
1. Aparición de dos nuevas clases sociales: la **burguesía industrial** y el **proletariado**.
2. Éxodo rural masivo y crecimiento acelerado de las ciudades industriales.
3. Nacimiento del movimiento obrero y los primeros sindicatos.`,
      },
      {
        id: "note-ww2",
        title: "Segunda Guerra Mundial: Causas y Fases",
        subjectId: "subj-his",
        folderId: "fold-humanidades",
        summary: "Del Tratado de Versalles a 1945: bandos, batallas decisivas y creación de la ONU.",
        tags: ["historia contemporánea", "siglo XX", "guerra"],
        coverColor: "amber",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 7,
        updatedAt: now - day * 3 + 5000,
        content: `## Causas principales
- **Tratado de Versalles (1919)**: impuso duras reparaciones a Alemania y generó un fuerte resentimiento económico y político.
- **Ascenso de totalitarismos**: nazismo en Alemania (Hitler), fascismo en Italia (Mussolini) y militarismo expansionista en Japón.
- **Política de apaciguamiento**: las potencias democráticas tardaron en frenar las anexiones iniciales hasta la ==invasión de Polonia el 1 de septiembre de 1939==.

## Bandos enfrentados
- **Potencias del Eje**: Alemania, Italia y Japón.
- **Aliados**: Reino Unido, Francia, Unión Soviética (desde 1941) y Estados Unidos (tras Pearl Harbor, diciembre 1941).

## Puntos de inflexión y consecuencias
- **Batalla de Stalingrado (1942-1943)**: frenó definitivamente el avance alemán en el frente oriental.
- **Desembarco de Normandía (Día D, 1944)**: abrió el frente occidental para liberar Europa.
- **Consecuencias**: creación de la **ONU** (1945), Declaración Universal de los Derechos Humanos y comienzo de la **Guerra Fría**.`,
      },
      {
        id: "note-newton",
        title: "Las 3 Leyes de Newton y Dinámica",
        subjectId: "subj-fis",
        folderId: "fold-formulas",
        summary: "Inercia, relación fuerza-aceleración (F = m·a) y principio de acción y reacción.",
        tags: ["mecánica", "dinámica", "física clásica"],
        coverColor: "cyan",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 5,
        updatedAt: now - day * 4,
        content: `## Resumen de las tres leyes
- **Primera Ley (Inercia)**: todo cuerpo permanece en reposo o en movimiento rectilíneo uniforme a menos que actúe sobre él una fuerza neta externa.
- **Segunda Ley (Fuerza y aceleración)**: la aceleración de un objeto es directamente proporcional a la fuerza neta e inversamente proporcional a su masa: ==F = m · a==.
- **Tercera Ley (Acción y reacción)**: a toda fuerza de acción ejercida por un cuerpo A sobre B corresponde una fuerza igual en magnitud y opuesta en dirección de B sobre A.

## Pasos para resolver problemas de dinámica
1. Dibuja el **diagrama de cuerpo libre** (peso \`P = m·g\`, normal \`N\`, rozamiento \`fr\`, tensión \`T\`).
2. Descompón las fuerzas en los ejes \`X\` e \`Y\`.
3. Aplica \`ΣFx = m · ax\` y \`ΣFy = m · ay\`.`,
      },
      {
        id: "note-literatura-figuras",
        title: "Figuras Literarias y Géneros Narrativos",
        subjectId: "subj-lit",
        folderId: "fold-humanidades",
        summary: "Metáfora, símil, hipérbole, personificación, anáfora y tipos de narrador con ejemplos claros.",
        tags: ["literatura", "retórica", "lengua"],
        coverColor: "rose",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 4,
        updatedAt: now - day * 2 + 8000,
        content: `## Figuras retóricas que siempre salen en examen
- **Metáfora**: identificación directa entre dos realidades sin usar "como" (ej. *"Tus ojos son dos luceros"*).
- **Símil o comparación**: relaciona dos elementos usando nexos comparativos como *"como"* o *"parece"* (ej. *"Fuerte como un roble"*).
- **Hipérbole**: exageración intencionada para dar énfasis (ej. *"Te llamé un millón de veces"*).
- **Personificación (prosopopeya)**: atribuir cualidades humanas a objetos o animales (ej. *"El viento susurraba secretos"*).
- **Anáfora**: repetición de una o más palabras al inicio de varios versos seguidos.
- **Oxímoron**: unión de dos términos de significado opuesto en una misma expresión (ej. *"Silencio ensordecedor"*).

## Tipos de narrador
- **Narrador omnisciente**: conoce los pensamientos, emociones y futuro de todos los personajes (3.ª persona).
- **Narrador protagonista**: cuenta su propia historia desde la 1.ª persona.
- **Narrador testigo**: relata lo que observa sin ser el personaje principal.`,
      },
      {
        id: "note-geografia-placas",
        title: "Placas Tectónicas, Climas y Biomas",
        subjectId: "subj-geo",
        folderId: "fold-ciencias",
        summary: "Cómo se mueve la litosfera, bordes convergentes/divergentes y los grandes biomas terrestres.",
        tags: ["geografía", "tectónica", "ecosistemas"],
        coverColor: "emerald",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 5,
        updatedAt: now - day * 3 + 9000,
        content: `## Tectónica de placas
La corteza terrestre está fragmentada en grandes bloques llamados ==placas tectónicas que flotan sobre la astenosfera== y se mueven por corrientes de convección del manto.

## Tipos de límites entre placas
- **Bordes convergentes**: las placas chocan entre sí; originan cordilleras (como los Andes o el Himalaya), terremotos y volcanes.
- **Bordes divergentes**: las placas se separan y el magma asciende creando nueva corteza oceánica (dorsales oceánicas).
- **Bordes transformantes**: las placas se deslizan lateralmente una junto a otra (ej. Falla de San Andrés).

## Principales biomas del mundo
- **Selva tropical**: alta temperatura y lluvias todo el año; máxima biodiversidad del planeta.
- **Desierto**: precipitaciones muy escasas y gran amplitud térmica entre el día y la noche.
- **Tundra**: temperaturas bajo cero gran parte del año y suelo congelado llamado *permafrost*.`,
      },
      {
        id: "note-filosofia-grecia",
        title: "Sócrates, Platón y Aristóteles",
        subjectId: "subj-fil",
        folderId: "fold-humanidades",
        summary: "Mayéutica, teoría de las Ideas (mito de la caverna) y el justo medio aristotélico.",
        tags: ["filosofía", "Grecia antigua", "ética"],
        coverColor: "violet",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 6,
        updatedAt: now - day * 4 + 3000,
        content: `## Sócrates (470–399 a. C.)
- **Mayéutica**: método de diálogo basado en hacer preguntas para que el interlocutor descubra la verdad por sí mismo.
- **Intelectualismo moral**: sostenía que ==quien conoce el bien actúa bien==; la maldad nace de la ignorancia (*"Solo sé que no sé nada"*).

## Platón (427–347 a. C.)
- **Teoría de las Ideas (Dualismo)**: distingue entre el **Mundo Sensible** (cambiante e imperfecto, captado por los sentidos) y el **Mundo Inteligible** (eterno y perfecto, hogar de las Ideas).
- **Alegoría de la caverna**: representa el paso de la ignorancia (sombras) al conocimiento verdadero (la luz del sol / Idea del Bien).

## Aristóteles (384–322 a. C.)
- **Empirismo y realismo**: rechazó los mundos separados; la esencia (forma) existe unida a la materia en las cosas reales (**hilemorfismo**).
- **Ética de la virtud (Justo Medio)**: la felicidad (*eudaimonía*) se alcanza cultivando hábitos virtuosos en el equilibrio entre dos extremos viciosos.`,
      },
      {
        id: "note-economia-basica",
        title: "Oferta, Demanda, Inflación y PIB",
        subjectId: "subj-eco",
        folderId: "fold-resumenes",
        summary: "Cómo se forman los precios en el mercado, qué mide el PIB y por qué sube la inflación.",
        tags: ["economía", "macroeconomía", "finanzas"],
        coverColor: "amber",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 3,
        updatedAt: now - day * 2 + 4000,
        content: `## Ley de Oferta y Demanda
- **Ley de la demanda**: cuando el precio de un bien sube, la cantidad demandada tiende a bajar (relación inversa).
- **Ley de la oferta**: cuando el precio sube, los productores están dispuestos a ofrecer más cantidad (relación directa).
- **Punto de equilibrio**: precio donde ==la cantidad ofrecida iguala a la cantidad demandada==, sin escasez ni excedente.

## Indicadores macroeconómicos clave
- **PIB (Producto Interno Bruto)**: valor monetario total de todos los bienes y servicios finales producidos dentro de un país durante un periodo.
- **Inflación**: aumento generalizado y sostenido de los precios, lo que reduce el poder adquisitivo del dinero.
- **Tasa de interés**: precio del dinero prestado; los bancos centrales la suben para frenar la inflación y la bajan para estimular el consumo.`,
      },
      {
        id: "note-ingles-tiempos",
        title: "Tiempos Verbales en Inglés y Phrasal Verbs",
        subjectId: "subj-ing",
        folderId: "fold-resumenes",
        summary: "Cuándo usar Present Perfect vs. Past Simple, condicionales y phrasal verbs más útiles.",
        tags: ["english", "grammar", "verbos"],
        coverColor: "rose",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 3,
        updatedAt: now - day * 1 + 10000,
        content: `## Present Perfect vs. Past Simple
- **Past Simple** (\`visited, went\`): acciones terminadas en un ==momento específico del pasado== (*yesterday, in 2020, last week*).
- **Present Perfect** (\`have/has + participio\`): experiencias sin fecha exacta o acciones que empezaron en el pasado y continúan hoy (*since, for, already, yet*).

## Condicionales básicos
- **Zero Conditional**: hechos universales (\`If + present, present\`).
- **First Conditional**: situaciones reales futuras (\`If + present, will + infinitive\`).
- **Second Conditional**: situaciones hipotéticas (\`If + past simple, would + infinitive\`).

## Phrasal Verbs imprescindibles
- **Give up**: rendirse o dejar un hábito.
- **Figure out**: descubrir o resolver un problema.
- **Look forward to**: esperar algo con ilusión.
- **Run out of**: quedarse sin existencias de algo.`,
      },
      {
        id: "note-psicologia-memoria",
        title: "Memoria y Técnicas Científicas de Estudio",
        subjectId: "subj-psi",
        folderId: "fold-resumenes",
        summary: "Cómo funciona la memoria a corto/largo plazo, curva del olvido, Active Recall y repetición espaciada.",
        tags: ["psicología", "aprendizaje", "productividad"],
        coverColor: "violet",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 2,
        updatedAt: now - 3600000 * 10,
        content: `## Tipos de memoria
- **Memoria de trabajo (corto plazo)**: retiene información unos segundos mientras resolvemos una tarea; su capacidad es limitada (~4 a 7 elementos).
- **Memoria a largo plazo**: almacena recuerdos duraderos mediante consolidación sináptica (el sueño es fundamental para este proceso).

## Técnicas con mayor evidencia científica
- **Active Recall (Recuerdo activo)**: ponerse a prueba con preguntas o flashcards en lugar de solo releer; ==fortalece las conexiones neuronales mucho más rápido==.
- **Repetición espaciada**: repasar en intervalos crecientes (1 día, 3 días, 7 días) para vencer la *curva del olvido* de Ebbinghaus.
- **Técnica Feynman**: explicar el tema en voz alta con palabras sencillas como si se lo enseñaras a un niño; revela de inmediato qué lagunas tienes.`,
      },
      {
        id: "note-js-moderno",
        title: "Fundamentos de JavaScript Moderno (ES6+)",
        subjectId: "subj-prg",
        folderId: "fold-ciencias",
        summary: "Variables let/const, funciones flecha, desestructuración y métodos de arrays.",
        tags: ["javascript", "web", "es6"],
        coverColor: "slate",
        coverAttachmentId: null,
        favorite: false,
        attachments: [],
        createdAt: now - day * 2,
        updatedAt: now - 3600000 * 6,
        content: `## Buenas prácticas con variables
Usa siempre \`const\` por defecto y \`let\` solo cuando necesites reasignar el valor. Evita \`var\` por su alcance de función.

## Métodos esenciales de Arrays
- **map()**: transforma cada elemento y devuelve un nuevo array del mismo tamaño.
- **filter()**: devuelve un nuevo array solo con los elementos que cumplen una condición.
- **reduce()**: acumula los elementos en un único valor (suma, objeto agrupado, etc.).

\`\`\`js
const notas = [8, 9.5, 6, 10];
const aprobadas = notas.filter(n => n >= 7);
const promedio = aprobadas.reduce((acc, n) => acc + n, 0) / aprobadas.length;
\`\`\`

## Desestructuración y Spread
- ¿Para qué sirve el operador spread (...) en JavaScript? :: Para copiar o combinar arrays y objetos sin mutar el original.`,
      },
    ];

    const decks = [
      {
        id: "deck-celula",
        title: "Orgánulos de la Célula Eucariota",
        subjectId: "subj-bio",
        noteId: "note-celula",
        createdAt: now - day * 3,
        cards: [
          { id: "c1", front: "¿Qué función cumple la mitocondria?", back: "Produce energía (ATP) mediante la respiración celular.", mastered: true },
          { id: "c2", front: "¿Qué sintetizan los ribosomas?", back: "Proteínas a partir del ARN mensajero (ARNm).", mastered: true },
          { id: "c3", front: "¿Qué hace el Aparato de Golgi?", back: "Modifica, empaqueta y distribuye proteínas y lípidos en vesículas.", mastered: false },
          { id: "c4", front: "¿Cuál es la diferencia entre RE rugoso y liso?", back: "El rugoso tiene ribosomas (sintetiza proteínas); el liso sintetiza lípidos.", mastered: false },
          { id: "c5", front: "Menciona 2 estructuras exclusivas de la célula vegetal", back: "Pared celular de celulosa y cloroplastos (además de una gran vacuola central).", mastered: false },
        ],
      },
      {
        id: "deck-derivadas",
        title: "Fórmulas rápidas de Derivadas",
        subjectId: "subj-mat",
        noteId: "note-derivadas",
        createdAt: now - day * 2,
        cards: [
          { id: "c6", front: "Derivada de f(x) = x^n", back: "f'(x) = n · x^(n-1)", mastered: true },
          { id: "c7", front: "Derivada de sin(x) y cos(x)", back: "(sin x)' = cos(x)   |   (cos x)' = -sin(x)", mastered: false },
          { id: "c8", front: "Regla del producto (u · v)'", back: "u' · v + u · v'", mastered: false },
          { id: "c9", front: "Derivada de ln(x)", back: "1 / x", mastered: true },
        ],
      },
      {
        id: "deck-filosofia",
        title: "Filosofía Clásica: Sócrates, Platón y Aristóteles",
        subjectId: "subj-fil",
        noteId: "note-filosofia-grecia",
        createdAt: now - day * 1,
        cards: [
          { id: "c10", front: "¿Qué es la Mayéutica de Sócrates?", back: "Método de preguntas guiadas para que el interlocutor descubra la verdad por sí mismo.", mastered: false },
          { id: "c11", front: "¿Qué dos mundos distingue Platón?", back: "El Mundo Sensible (cambiante, sentidos) y el Mundo Inteligible (eterno, Ideas).", mastered: false },
          { id: "c12", front: "¿Qué es el Justo Medio en Aristóteles?", back: "La virtud entendida como equilibrio entre dos extremos viciosos para alcanzar la felicidad.", mastered: false },
        ],
      },
    ];

    const quizzes = [
      {
        id: "quiz-bio-1",
        title: "Repaso Express: Biología Celular",
        subjectId: "subj-bio",
        noteId: "note-celula",
        bestScore: null,
        attempts: 0,
        questions: [
          {
            id: "q1", type: "single",
            question: "¿Qué orgánulo se encarga principalmente de generar ATP?",
            options: ["Lisosoma", "Mitocondria", "Aparato de Golgi", "Ribosoma"],
            correctIndex: 1,
            explanation: "Las mitocondrias realizan la respiración celular aeróbica y producen la mayor parte del ATP.",
          },
          {
            id: "q2", type: "single",
            question: "¿Qué estructura diferencia a una célula vegetal de una animal?",
            options: ["Membrana plasmática", "Ribosomas", "Pared celular de celulosa", "Núcleo"],
            correctIndex: 2,
            explanation: "Las células vegetales poseen pared celular de celulosa y cloroplastos.",
          },
          {
            id: "q3", type: "single",
            question: "¿Cuál es la función de los lisosomas?",
            options: ["Digestión celular", "Síntesis de ADN", "Fotosíntesis", "Transporte de oxígeno"],
            correctIndex: 0,
            explanation: "Los lisosomas contienen enzimas hidrolíticas encargadas de degradar desechos.",
          },
        ],
      },
      {
        id: "quiz-his-1",
        title: "Quiz: Revolución Industrial",
        subjectId: "subj-his",
        noteId: "note-rev-industrial",
        bestScore: null,
        attempts: 0,
        questions: [
          {
            id: "q4", type: "single",
            question: "¿En qué país comenzó la Primera Revolución Industrial?",
            options: ["Francia", "Alemania", "Gran Bretaña", "Estados Unidos"],
            correctIndex: 2,
            explanation: "Gran Bretaña reunía carbón, hierro, capital comercial y revolución agrícola.",
          },
          {
            id: "q5", type: "single",
            question: "¿Quién perfeccionó la máquina de vapor en 1769?",
            options: ["James Watt", "Isaac Newton", "Thomas Edison", "Nikola Tesla"],
            correctIndex: 0,
            explanation: "James Watt incorporó el condensador separado en 1769.",
          },
          {
            id: "q6", type: "single",
            question: "¿Qué dos clases sociales se consolidaron con la industrialización?",
            options: [
              "Señores feudales y siervos",
              "Burguesía industrial y proletariado",
              "Clero y artesanos gremiales",
              "Patricios y plebeyos",
            ],
            correctIndex: 1,
            explanation: "La economía fabril consolidó a la burguesía dueña del capital y al proletariado obrero.",
          },
        ],
      },
    ];

    return {
      version: 2,
      subjects,
      folders,
      notes,
      decks,
      quizzes,
      paths: [],
      audios: [],
      stats: {
        pomodoroSessions: 0,
        quizzesCompleted: 0,
        lastSessionGoal: "",
        totalXp: 0,
        streak: 1,
        gameScores: {},
      },
    };
  }

  global.KnowSeed = {
    COVER_GRADIENTS,
    createSeedData,
  };
})(window);
