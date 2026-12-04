import { worksheetYears } from "./worksheet-catalogue.mjs?v=1";

// Years 7–10 descriptions from the SCSA mandated Science curriculum (2026).
const source = [
  {
    "year": 7,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Classification helps to order and organise the diversity of life on Earth into a hierarchy from kingdom to species; classification tools, including dichotomous keys, can be developed and used to classify organisms",
    "topics": "classification|identification keys|dichotomous",
    "evidence": ""
  },
  {
    "year": 7,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Food chains and food webs can be used to represent energy flow in ecosystems and predict possible impacts of human activity",
    "topics": "food chains?|food webs?|energy flow",
    "evidence": ""
  },
  {
    "year": 8,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Cells are the basic units of living things and can be viewed with a compound microscope; cells contain organelles and structures with specialised functions; animal cells include the cell membrane, cytoplasm, nucleus and mitochondria; plant cells include the cell membrane, cytoplasm, nucleus, mitochondria, cell wall, chloroplasts and large vacuoles",
    "topics": "cells and microscopy|living things and cells|cell structure|organelles|microscop",
    "evidence": ""
  },
  {
    "year": 8,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Flowering plant and vertebrate systems carry out specialised functions that enable them to survive and reproduce, including systems for gas exchange, transportation of materials around the organism and reproduction",
    "topics": "plant and animal systems|plant structure and function|digestive system|digestion and nutrition|respiratory system|circulatory system|plant systems|reproduction",
    "evidence": ""
  },
  {
    "year": 9,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Plants and animals have structural, behavioural and physiological adaptations that enable their survival in their environment",
    "topics": "adaptations?",
    "evidence": "structural adaptation|behavio[u]ral adaptation|physiological adaptation|adaptations?|camouflage"
  },
  {
    "year": 9,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Organisms have mechanisms to respond to changes in their environment; endotherms and ectotherms respond differently to changes in external temperature; tropisms help plants respond to external stimuli",
    "topics": "responses and coordination|adaptations?",
    "evidence": "response|stimulus|nervous system|hormones?|thermoregulation|endotherm|ectotherm|homeostasis"
  },
  {
    "year": 9,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Population size and species diversity can be affected by abiotic and biotic factors; sampling techniques can be used to monitor abiotic factors and estimate numbers of organisms; ecological monitoring can be used to inform ecosystem health and impacts of human activity",
    "topics": "ecosystems|populations|biotic|sampling",
    "evidence": "population|species diversity|abiotic|biotic|quadrat|transect|sampling"
  },
  {
    "year": 10,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Cell division processes of meiosis and mitosis produce new cells with chromosome numbers specific to their role; chromosomes contain genes that are composed of DNA (deoxyribonucleic acid)",
    "topics": "dna|cell division|chromosomes",
    "evidence": "mitosis|meiosis|cell division|chromosome number|haploid|diploid|dna structure|genetic code|protein synthesis"
  },
  {
    "year": 10,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "Patterns of monohybrid inheritance, including autosomal dominant/recessive and sex-linked recessive inheritance, can be predicted using pedigrees and Punnett square crosses",
    "topics": "inheritance|genetics|dna",
    "evidence": "monohybrid|punnett|pedigree|autosomal|sex.linked|dominant allele|recessive allele|genotype|phenotype|inheritance"
  },
  {
    "year": 10,
    "strand": "Biological sciences",
    "group": "Science understanding",
    "statement": "The theory of evolution by natural selection explains the past and present diversity of living things, including variation within a species, adaptations and speciation",
    "topics": "evolution|natural selection",
    "evidence": "evolution|natural selection|speciation|fossil record|selection pressure|adaptation"
  },
  {
    "year": 7,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Properties of the different states of matter can be explained by the motion and arrangement of atoms and molecules (particles); states can change with the addition or removal of energy",
    "topics": "states of matter|particle model",
    "evidence": "states? of matter|particle model|diffusion|melting|freezing|evaporation|condensation|sublimation|boiling"
  },
  {
    "year": 7,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Mixtures, including solutions, contain a combination of pure substances that can be separated based on their physical properties; a variety of techniques can be used to separate mixtures, including sieving, magnetic separation, decantation, filtration, evaporation, crystallisation, chromatography and distillation",
    "topics": "mixtures|separation|separating",
    "evidence": "mixtures?|solutions?|filtration|distillation|chromatography|decant|solubility|solvent"
  },
  {
    "year": 8,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Matter is composed of atoms which contain protons, neutrons and electrons; matter can be classified as elements or compounds which can be compared using different representations, including symbols, formulae and models",
    "topics": "atoms|elements|compounds",
    "evidence": "atoms?|subatomic|protons?|neutrons?|electrons?|elements?|compounds?|formula"
  },
  {
    "year": 8,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Elements of the periodic table can be classified as metals and non-metals based on their physical properties",
    "topics": "metals and|atomic structure|elements and compounds",
    "evidence": "non.metals?|metals and non|physical properties of metals|malleab|ductil"
  },
  {
    "year": 8,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Changes to substances can be classified as physical or chemical; chemical changes involve the formation of new substances",
    "topics": "physical and chemical change",
    "evidence": ""
  },
  {
    "year": 9,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "The atomic number and mass number of an element can be used to determine the number of protons, neutrons and electrons in an atom of the element; isotopes of an element have the same number of protons but different numbers of neutrons in their nuclei and have the same chemical properties",
    "topics": "atomic structure|isotopes",
    "evidence": "atomic number|mass number|isotopes?|protons?|neutrons?|subatomic"
  },
  {
    "year": 9,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "The structure and properties of atoms relate to the organisation of the elements in the periodic table; elements in the same group on the periodic table have similar properties",
    "topics": "periodic table|atomic structure",
    "evidence": "periodic table|periodic trends|valence|electron shells?|alkali metals|noble gases|halogens"
  },
  {
    "year": 9,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Compounds are formed when electrons are transferred from one atom to another or are shared between atoms; non-metal elements combine to form covalent substances; positively charged ions and negatively charged ions combine to form ionic compounds; compounds can be represented using chemical formulae and models",
    "topics": "atomic structure|formulae|chemical bonding|ionic|covalent",
    "evidence": "ionic|covalent|bonding|chemical formula|chemical compounds|polyatomic"
  },
  {
    "year": 9,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Chemical reactions involve rearranging atoms to form new substances; word and balanced chemical equations can be used to represent the rearrangement of atoms in a chemical reaction and demonstrate the law of conservation of mass",
    "topics": "chemical equations|chemical reactions and equations|conservation of mass",
    "evidence": ""
  },
  {
    "year": 10,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "The ability of atoms to form chemical bonds can be explained by the arrangement of electrons in the atom; ionic bonding involves electron transfer and covalent bonding involves sharing of electrons",
    "topics": "ionic|covalent|bonding|chemical reactions",
    "evidence": "ionic bond|covalent bond|ionic compound|electron transfer|sharing electrons|dot and cross|valence electron|lewis structure"
  },
  {
    "year": 10,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "Reactions follow general patterns that help to predict the reaction products, including precipitation reactions and reactions of acids with bases, metals and carbonates; word and balanced chemical equations can be used to represent these reactions",
    "topics": "patterns of chemical|acid reactions|acids, bases|reactions of metals|types of chemical reactions|precipitation",
    "evidence": ""
  },
  {
    "year": 10,
    "strand": "Chemical sciences",
    "group": "Science understanding",
    "statement": "The rate at which a reaction occurs can be altered by changing factors, including temperature, concentration and the surface area of a reactant",
    "topics": "rates? of reaction|reaction rates?",
    "evidence": ""
  },
  {
    "year": 7,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Celestial objects can be classified as planets, stars, moons, asteroids, meteoroids, comets, constellations and galaxies; planets in our solar system have distinguishing features, including composition, temperature, size, orbit, rotation, tilt of axis, moons and rings",
    "topics": "solar system|astronomy|earth, sun",
    "evidence": "planets?|asteroids?|meteoroids?|comets?|celestial|constellations?|solar system"
  },
  {
    "year": 7,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Predictable phenomena on Earth caused by its position relative to the Sun and the Moon, including lunar phases, eclipses, seasons and tides",
    "topics": "earth, sun|astronomy|solar system",
    "evidence": "lunar phases|phases of the moon|eclipses?|seasons?|tides?|day and night"
  },
  {
    "year": 8,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "The theory of plate tectonics explains global patterns of geological activity, including the formation of features at divergent, convergent and transform plate boundaries",
    "topics": "plate tectonics|geological activity",
    "evidence": ""
  },
  {
    "year": 8,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Rocks are composed of minerals; the key processes of the rock cycle are involved in the formation of igneous, sedimentary and metamorphic rocks; the properties of these rocks reflect their formation and influence their use",
    "topics": "rocks|rock cycle",
    "evidence": "rock cycle|igneous|sedimentary|metamorphic|rock formation|weathering"
  },
  {
    "year": 8,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Minerals can be classified using physical properties, including colour, streak, lustre, transparency, hardness and cleavage; useful resources can be extracted from minerals",
    "topics": "minerals|rocks",
    "evidence": "minerals?|streak|lustre|hardness|cleavage|mining"
  },
  {
    "year": 9,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Global systems, including the carbon and water cycles, rely on interactions involving the biosphere, lithosphere, hydrosphere and atmosphere",
    "topics": "global systems|climate change|carbon cycle",
    "evidence": "carbon cycle|water cycle|biosphere|lithosphere|hydrosphere|atmosphere|carbon sinks?"
  },
  {
    "year": 9,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Changes to global systems can be used to explain patterns of global climate change",
    "topics": "climate change|global systems",
    "evidence": "climate change|greenhouse effect|greenhouse gases|global warming|carbon emissions"
  },
  {
    "year": 10,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "The formation of stars, galaxies and planetary systems has continued since the time of the Big Bang; stars have a life cycle determined by their mass",
    "topics": "stars|universe|galax|astronomy",
    "evidence": "stars?|supernova|stellar|galax|big bang|cosmic microwave|red.?shift|planetary system"
  },
  {
    "year": 10,
    "strand": "Earth and space sciences",
    "group": "Science understanding",
    "statement": "Space exploration contributes to knowledge of the formation and evolution of the universe and Earth, as well as provides useful tools and technologies to improve our life on Earth",
    "topics": "space exploration|stars|universe|astronomy",
    "evidence": "space exploration|space technolog|space missions?|satellites?|space telescop|space probes?|rockets?"
  },
  {
    "year": 7,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Change to an object’s motion is caused by unbalanced forces, including friction, gravitational, magnetic and electrostatic forces; the unit of measurement for force is the newton",
    "topics": "forces|magnet|simple machines",
    "evidence": "forces?|friction|gravity|gravitational|magnet|electrostatic|newtons?|balanced|unbalanced"
  },
  {
    "year": 7,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Simple machines, including levers, inclined planes and wheels and axles, provide a mechanical advantage, including force, distance and speed advantage",
    "topics": "simple machines|levers|forces",
    "evidence": "simple machines?|levers?|inclined planes?|pulleys?|wheel and axle|mechanical advantage|fulcrum"
  },
  {
    "year": 8,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "The different forms of energy can be classified as either kinetic or potential energy; energy transformations and transfers cause change within systems",
    "topics": "energy transfers|energy transformations|heat transfer|electrical circuits",
    "evidence": "kinetic energy|potential energy|energy transfers?|energy transformations?|forms of energy|energy conversion"
  },
  {
    "year": 8,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Heat is transferred by conduction in solids, convection in liquids and gases, and radiation in all states; heat can be reflected and absorbed",
    "topics": "heat transfer|energy transfers and heat",
    "evidence": "conduction|convection|radiation|thermal energy|insulation"
  },
  {
    "year": 8,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "The flow of electricity through a circuit is affected by the type of circuit; a load placed in a circuit transforms electrical energy into other forms of energy; safety switches and circuit breakers are devices installed in buildings to protect people and electrical systems",
    "topics": "electrical circuits|electric circuits",
    "evidence": ""
  },
  {
    "year": 9,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Sound waves are longitudinal waves produced by vibrating objects; sound waves travel through solids, liquids and gases at different speeds; sound is reflected when coming into contact with a solid or liquid surface",
    "topics": "sound|waves|light and optics",
    "evidence": "sound|acoustic|longitudinal|compressions?|rarefactions?|pitch|hearing"
  },
  {
    "year": 9,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Light is an electromagnetic wave; light is made up of photons that have both particle and wave properties; light can be reflected from plane and curved mirrors and refracted when passing through concave and convex lenses",
    "topics": "light|optics|waves",
    "evidence": "light waves?|light rays?|optics|electromagnetic|reflection of light|refraction|photons?|mirrors?|lenses|visible light|light and (colour|color)|shadows?|prisms?"
  },
  {
    "year": 10,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Motion can be quantitatively determined; quantities, including time, distance, displacement, speed, velocity and acceleration, can be classified as scalar or vector; vector diagrams can be used to represent the magnitude and direction of motion",
    "topics": "motion|physics",
    "evidence": "speed|velocity|acceleration|distance.time|displacement|motion graphs?|kinematics"
  },
  {
    "year": 10,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "Newton’s laws of motion can be used to predict motion; the relationship between force, mass and acceleration of objects can be quantitatively determined",
    "topics": "motion|forces",
    "evidence": "newton|inertia|unbalanced forces?|net force|resultant force|force and acceleration"
  },
  {
    "year": 10,
    "strand": "Physical sciences",
    "group": "Science understanding",
    "statement": "The law of conservation of energy can be applied to analyse system efficiency in terms of energy inputs and outputs, transfers and transformations",
    "topics": "conservation of energy|motion and energy|efficiency",
    "evidence": ""
  },
  {
    "year": 7,
    "strand": "Questioning and predicting",
    "group": "Science inquiry",
    "statement": "Propose investigable questions and make predictions based on scientific knowledge to explore scientific models, identify patterns and test relationships",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "investigable question|research question|hypothes|predict"
  },
  {
    "year": 8,
    "strand": "Questioning and predicting",
    "group": "Science inquiry",
    "statement": "Propose investigable questions and make predictions based on scientific knowledge to explore scientific models, identify patterns and test relationships",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "investigable question|research question|hypothes|predict"
  },
  {
    "year": 9,
    "strand": "Questioning and predicting",
    "group": "Science inquiry",
    "statement": "Propose investigable questions and hypotheses to test relationships and develop explanatory models",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "investigable question|research question|hypothes|predict"
  },
  {
    "year": 10,
    "strand": "Questioning and predicting",
    "group": "Science inquiry",
    "statement": "Propose investigable questions and hypotheses to test relationships and develop explanatory models",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "investigable question|research question|hypothes|predict"
  },
  {
    "year": 7,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Plan and conduct reproducible investigations to answer questions; recognise and manage risks and consider ethical issues",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "fair test|control variables?|risk assessment|independent variable|dependent variable|experimental design|investigation plan"
  },
  {
    "year": 7,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Select and use equipment to generate and record data with precision, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "measur|precision|calibrat|graduated cylinder|sample size|equipment"
  },
  {
    "year": 8,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Plan and conduct reproducible investigations to answer questions; recognise and manage risks and consider ethical issues",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "fair test|control variables?|risk assessment|independent variable|dependent variable|experimental design|investigation plan"
  },
  {
    "year": 8,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Select and use equipment to generate and record data with precision, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "measur|precision|calibrat|graduated cylinder|sample size|equipment"
  },
  {
    "year": 9,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Plan and conduct valid and reproducible investigations to answer questions and test hypotheses; develop and follow risk assessments, and consider ethical issues",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "fair test|control variables?|risk assessment|independent variable|dependent variable|experimental design|investigation plan"
  },
  {
    "year": 9,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Select and use equipment to generate and record data with precision to obtain appropriate sample sizes and replicable data, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "measur|precision|calibrat|graduated cylinder|sample size|equipment"
  },
  {
    "year": 10,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Plan and conduct valid and reproducible investigations to answer questions and test hypotheses; develop and follow risk assessments, and consider ethical issues",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "fair test|control variables?|risk assessment|independent variable|dependent variable|experimental design|investigation plan"
  },
  {
    "year": 10,
    "strand": "Planning and conducting",
    "group": "Science inquiry",
    "statement": "Select and use equipment to generate and record data with precision to obtain appropriate sample sizes and replicable data, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "measur|precision|calibrat|graduated cylinder|sample size|equipment"
  },
  {
    "year": 7,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Construct appropriate representations, including tables, graphs, models and mathematical relationships, to organise and process data and information",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "plot|graph|data table|line of best fit|scatter|axis|descriptive statistics"
  },
  {
    "year": 7,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Analyse data and information to describe patterns and relationships; identify anomalies and draw conclusions based on evidence",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "anomal|outlier|trend|pattern|interpret|conclusion"
  },
  {
    "year": 8,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Construct appropriate representations, including tables, graphs, models and mathematical relationships, to organise and process data and information",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "plot|graph|data table|line of best fit|scatter|axis|descriptive statistics"
  },
  {
    "year": 8,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Analyse data and information to describe patterns and relationships; identify anomalies and draw conclusions based on evidence",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "anomal|outlier|trend|pattern|interpret|conclusion"
  },
  {
    "year": 9,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Select and construct appropriate representations, including tables, graphs, descriptive statistics, models and mathematical relationships, to organise and process data and information",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "plot|graph|data table|line of best fit|scatter|axis|descriptive statistics"
  },
  {
    "year": 9,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Analyse and connect a variety of data and information to explain patterns, relationships and anomalies, and draw conclusions based on evidence",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "anomal|outlier|trend|pattern|interpret|conclusion"
  },
  {
    "year": 10,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Select and construct appropriate representations, including tables, graphs, descriptive statistics, models and mathematical relationships, to organise and process data and information",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "plot|graph|data table|line of best fit|scatter|axis|descriptive statistics"
  },
  {
    "year": 10,
    "strand": "Processing, modelling and analysing",
    "group": "Science inquiry",
    "statement": "Analyse and connect a variety of data and information to explain patterns, relationships and anomalies, and draw conclusions based on evidence",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "anomal|outlier|trend|pattern|interpret|conclusion"
  },
  {
    "year": 7,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Reflect on scientific investigations, including evaluating the quality of the data collected, and identifying improvements",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "validity|reliab|systematic error|random error|limitations?|improvements?"
  },
  {
    "year": 7,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Construct evidence-based arguments to support conclusions or evaluate claims",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "evidence.based|evaluate.{0,15}claim|support.{0,15}claim|justif"
  },
  {
    "year": 8,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Reflect on scientific investigations, including evaluating the quality of the data collected, and identifying improvements",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "validity|reliab|systematic error|random error|limitations?|improvements?"
  },
  {
    "year": 8,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Construct evidence-based arguments to support conclusions or evaluate claims",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "evidence.based|evaluate.{0,15}claim|support.{0,15}claim|justif"
  },
  {
    "year": 9,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Evaluate validity and reliability of methods and validity of conclusions, including identifying possible sources of error, and describe specific ways to improve the quality of the data",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "validity|reliab|systematic error|random error|limitations?|improvements?"
  },
  {
    "year": 9,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Construct arguments based on analysis of a variety of evidence to support conclusions or evaluate claims",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "evidence.based|evaluate.{0,15}claim|support.{0,15}claim|justif"
  },
  {
    "year": 10,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Evaluate validity and reliability of methods and validity of conclusions, including identifying possible sources of error, and describe specific ways to improve the quality of the data",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "validity|reliab|systematic error|random error|limitations?|improvements?"
  },
  {
    "year": 10,
    "strand": "Evaluating",
    "group": "Science inquiry",
    "statement": "Construct arguments based on analysis of a variety of evidence to support conclusions or evaluate claims",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "evidence.based|evaluate.{0,15}claim|support.{0,15}claim|justif"
  },
  {
    "year": 7,
    "strand": "Communicating",
    "group": "Science inquiry",
    "statement": "Communicate ideas, findings and information for specific purposes and audiences, including selection of appropriate content, language and text features, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "scientific report|lab report|audiences?|communicat|present your findings"
  },
  {
    "year": 8,
    "strand": "Communicating",
    "group": "Science inquiry",
    "statement": "Communicate ideas, findings and information for specific purposes and audiences, including selection of appropriate content, language and text features, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "scientific report|lab report|audiences?|communicat|present your findings"
  },
  {
    "year": 9,
    "strand": "Communicating",
    "group": "Science inquiry",
    "statement": "Communicate scientific ideas and information for specific purposes and audiences, including constructing evidence-based arguments and selection of appropriate content, language and text features, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "scientific report|lab report|audiences?|communicat|present your findings"
  },
  {
    "year": 10,
    "strand": "Communicating",
    "group": "Science inquiry",
    "statement": "Communicate scientific ideas and information for specific purposes and audiences, including constructing evidence-based arguments and selection of appropriate content, language and text features, using digital tools as appropriate",
    "topics": "scientific inquiry|scientific investigation|laboratory|data, graphs|data interpretation|variables|forensic science",
    "evidence": "scientific report|lab report|audiences?|communicat|present your findings"
  },
  {
    "year": 7,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how the development of scientific knowledge has benefited from collaboration across disciplines and the contributions of people from a variety of cultures",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "collaborat|scientists|technolog|engineer"
  },
  {
    "year": 7,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how science understanding and skills have influenced the development of individual, community and workplace practices",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "society|community|workplace|environmental impact|social impact|contemporary issues"
  },
  {
    "year": 8,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how the development of scientific knowledge has benefited from collaboration across disciplines and the contributions of people from a variety of cultures",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "collaborat|scientists|technolog|engineer"
  },
  {
    "year": 8,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how science understanding and skills have influenced the development of individual, community and workplace practices",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "society|community|workplace|environmental impact|social impact|contemporary issues"
  },
  {
    "year": 9,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how advances in scientific understanding often rely on developments in technologies and engineering, and technological and engineering advances are often linked to scientific discoveries",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "collaborat|scientists|technolog|engineer"
  },
  {
    "year": 9,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how proposed scientific responses to contemporary issues may impact on society",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "society|community|workplace|environmental impact|social impact|contemporary issues"
  },
  {
    "year": 10,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how advances in scientific understanding often rely on developments in technologies and engineering, and technological and engineering advances are often linked to scientific discoveries",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "collaborat|scientists|technolog|engineer"
  },
  {
    "year": 10,
    "strand": "Collaborating and applying",
    "group": "Science inquiry",
    "statement": "Illustrate how proposed scientific responses to contemporary issues may impact on society",
    "topics": "science, technology and society|medical science|forensic science",
    "evidence": "society|community|workplace|environmental impact|social impact|contemporary issues"
  }
];

export const curriculumPoints = source.map(({ topics, evidence, ...point }, index) => ({
  ...point,
  id: `science-${point.year}-${index + 1}`,
  topics: new RegExp(topics, 'i'),
  evidence: evidence ? new RegExp(`\\b(?:${evidence})`, 'i') : null
}));

export function matchesCurriculumPoint(row, point) {
  if (row.subject !== 'Science' || (row.collection || 'curriculum') !== 'curriculum' ||
      !(row.worksheet || row.file) || !worksheetYears(row).includes(String(point.year))) return false;

  const types = row.resourceTypes?.length ? row.resourceTypes : [row.resourceType || row.format || 'Worksheet'];
  if (types.every(type => /^answer[ -]?key$/i.test(type))) return false;

  const topics = [row.topic, row.supportingTopic, row.curriculumTopic].filter(Boolean);
  if (!topics.some(topic => point.topics.test(topic))) return false;
  if (!point.evidence) return true;

  const topicLabels = new Set(topics.map(topic => topic.toLowerCase()));
  const keywords = (row.keywords || []).filter(keyword => !topicLabels.has(String(keyword).toLowerCase()));
  const searchable = [row.title, ...keywords, row.searchText];
  return searchable.some(value => value && point.evidence.test(value));
}
