export const MARVEL_MULTIVERSE = {};
/**
 * The set of Ability Scores used within the system.
 * @type {Object}
 */
MARVEL_MULTIVERSE.abilities = {
    mle: 'MARVEL_MULTIVERSE.Ability.Mel.long',
    agl: 'MARVEL_MULTIVERSE.Ability.Agl.long',
    res: 'MARVEL_MULTIVERSE.Ability.Res.long',
    vig: 'MARVEL_MULTIVERSE.Ability.Vig.long',
    ego: 'MARVEL_MULTIVERSE.Ability.Ego.long',
    log: 'MARVEL_MULTIVERSE.Ability.Log.long',
};

MARVEL_MULTIVERSE.damageAbilityAbr = {
    Melee: 'mle',
    Agility: 'agl',
    Ego: 'ego',
    Logic: 'log',
};

MARVEL_MULTIVERSE.damageAbility = Object.fromEntries(
    Object.keys(MARVEL_MULTIVERSE.damageAbilityAbr).map((k) => [
        MARVEL_MULTIVERSE.damageAbilityAbr[k],
        k,
    ])
);

MARVEL_MULTIVERSE.MARVEL_RESULTS = {
    1: {
        label: 'MARVEL_MULTIVERSE.MarvelResult.M',
        image: `systems/marvel-multiverso-rpg/assets/icons/marvel-1.svg`,
    },
    2: {
        label: 'MARVEL_MULTIVERSE.MarvelResult.2',
        image: `systems/marvel-multiverso-rpg/assets/icons/marvel-2.svg`,
    },
    3: {
        label: 'MARVEL_MULTIVERSE.MarvelResult.3',
        image: `systems/marvel-multiverso-rpg/assets/icons/marvel-3.svg`,
    },
    4: {
        label: 'MARVEL_MULTIVERSE.MarvelResult.4',
        image: `systems/marvel-multiverso-rpg/assets/icons/marvel-4.svg`,
    },
    5: {
        label: 'MARVEL_MULTIVERSE.MarvelResult.5',
        image: `systems/marvel-multiverso-rpg/assets/icons/marvel-5.svg`,
    },
    6: {
        label: 'MARVEL_MULTIVERSE.MarvelResult.6',
        image: `systems/marvel-multiverso-rpg/assets/icons/marvel-6.svg`,
    },
};

MARVEL_MULTIVERSE.DICE_RESULTS = {
    1: {
        label: 'MARVEL_MULTIVERSE.DiceResult.1',
        image: `systems/marvel-multiverso-rpg/assets/icons/1.svg`,
    },
    2: {
        label: 'MARVEL_MULTIVERSE.DiceResult.2',
        image: `systems/marvel-multiverso-rpg/assets/icons/2.svg`,
    },
    3: {
        label: 'MARVEL_MULTIVERSE.DiceResult.3',
        image: `systems/marvel-multiverso-rpg/assets/icons/3.svg`,
    },
    4: {
        label: 'MARVEL_MULTIVERSE.DiceResult.4',
        image: `systems/marvel-multiverso-rpg/assets/icons/4.svg`,
    },
    5: {
        label: 'MARVEL_MULTIVERSE.DiceResult.5',
        image: `systems/marvel-multiverso-rpg/assets/icons/5.svg`,
    },
    6: {
        label: 'MARVEL_MULTIVERSE.DiceResult.6',
        image: `systems/marvel-multiverso-rpg/assets/icons/6.svg`,
    },
};

MARVEL_MULTIVERSE.sizes = {
    microscopic: {
        label: 'MARVEL_MULTIVERSE.Size.Microscopic',
        sizeMultiplier: 0,
    },
    miniature: { label: 'MARVEL_MULTIVERSE.Size.Miniature', sizeMultiplier: 0 },
    tiny: { label: 'MARVEL_MULTIVERSE.Size.Tiny', sizeMultiplier: 0 },
    little: { label: 'MARVEL_MULTIVERSE.Size.Little', sizeMultiplier: 0.25 },
    small: { label: 'MARVEL_MULTIVERSE.Size.Small', sizeMultiplier: 0 },
    average: { label: 'MARVEL_MULTIVERSE.Size.Average', sizeMultiplier: 0 },
    big: { label: 'MARVEL_MULTIVERSE.Size.Big', sizeMultiplier: 0 },
    huge: { label: 'MARVEL_MULTIVERSE.Size.Huge', sizeMultiplier: 5 },
    gigantic: { label: 'MARVEL_MULTIVERSE.Size.Gigantic', sizeMultiplier: 20 },
    titanic: { label: 'MARVEL_MULTIVERSE.Size.Titanic', sizeMultiplier: 80 },
    gargantuan: {
        label: 'MARVEL_MULTIVERSE.Size.Gargantuan',
        sizeMultiplier: 320,
    },
};

MARVEL_MULTIVERSE.powersets = {
    basic: { label: 'Basic', i18n: 'MARVEL_MULTIVERSE.PowerSet.basic' },
    elementalControl: { label: 'Elemental Control', i18n: 'MARVEL_MULTIVERSE.PowerSet.elementalControl' },
    healing: { label: 'Healing', i18n: 'MARVEL_MULTIVERSE.PowerSet.healing' },
    illusion: { label: 'Illusion', i18n: 'MARVEL_MULTIVERSE.PowerSet.illusion' },
    luck: { label: 'Luck', i18n: 'MARVEL_MULTIVERSE.PowerSet.luck' },
    magic: { label: 'Magic', i18n: 'MARVEL_MULTIVERSE.PowerSet.magic' },
    magicChaos: { label: 'Magic: Chaos', i18n: 'MARVEL_MULTIVERSE.PowerSet.magicChaos' },
    magicDemonic: { label: 'Magic: Demonic', i18n: 'MARVEL_MULTIVERSE.PowerSet.magicDemonic' },
    magicSorcery: { label: 'Magic: Sorcery', i18n: 'MARVEL_MULTIVERSE.PowerSet.magicSorcery' },
    martialArts: { label: 'Martial Arts', i18n: 'MARVEL_MULTIVERSE.PowerSet.martialArts' },
    meleeWeapons: { label: 'Melee Weapons', i18n: 'MARVEL_MULTIVERSE.PowerSet.meleeWeapons' },
    narrative: { label: 'Narrative', i18n: 'MARVEL_MULTIVERSE.PowerSet.narrative' },
    omniversalTravel: { label: 'Omniversal Travel', i18n: 'MARVEL_MULTIVERSE.PowerSet.omniversalTravel' },
    omniversalTravelDimensional: { label: 'Omniversal Travel: Dimensional', i18n: 'MARVEL_MULTIVERSE.PowerSet.omniversalTravelDimensional' },
    omniversalTravelMultiversal: { label: 'Omniversal Travel: Multiversal', i18n: 'MARVEL_MULTIVERSE.PowerSet.omniversalTravelMultiversal' },
    omniversalTravelTime: { label: 'Omniversal Travel: Time', i18n: 'MARVEL_MULTIVERSE.PowerSet.omniversalTravelTime' },
    phasing: { label: 'Phasing', i18n: 'MARVEL_MULTIVERSE.PowerSet.phasing' },
    plasticity: { label: 'Plasticity', i18n: 'MARVEL_MULTIVERSE.PowerSet.plasticity' },
    powerControl: { label: 'Power Control', i18n: 'MARVEL_MULTIVERSE.PowerSet.powerControl' },
    rangedWeapons: { label: 'Ranged Weapons', i18n: 'MARVEL_MULTIVERSE.PowerSet.rangedWeapons' },
    resize: { label: 'Resize', i18n: 'MARVEL_MULTIVERSE.PowerSet.resize' },
    shieldBearer: { label: 'Shield Bearer', i18n: 'MARVEL_MULTIVERSE.PowerSet.shieldBearer' },
    sixthSense: { label: 'Sixth Sense', i18n: 'MARVEL_MULTIVERSE.PowerSet.sixthSense' },
    spiderPowers: { label: 'Spider-Powers', i18n: 'MARVEL_MULTIVERSE.PowerSet.spiderPowers' },
    superSpeed: { label: 'Super-Speed', i18n: 'MARVEL_MULTIVERSE.PowerSet.superSpeed' },
    superStrength: { label: 'Super-Strength', i18n: 'MARVEL_MULTIVERSE.PowerSet.superStrength' },
    tactics: { label: 'Tactics', i18n: 'MARVEL_MULTIVERSE.PowerSet.tactics' },
    telekinesis: { label: 'Telekinesis', i18n: 'MARVEL_MULTIVERSE.PowerSet.telekinesis' },
    telepathy: { label: 'Telepathy', i18n: 'MARVEL_MULTIVERSE.PowerSet.telepathy' },
    teleportation: { label: 'Teleportation', i18n: 'MARVEL_MULTIVERSE.PowerSet.teleportation' },
    translation: { label: 'Translation', i18n: 'MARVEL_MULTIVERSE.PowerSet.translation' },
    weatherControl: { label: 'Weather Control', i18n: 'MARVEL_MULTIVERSE.PowerSet.weatherControl' },
};

MARVEL_MULTIVERSE.reverseSetList = Object.fromEntries(
    Object.keys(MARVEL_MULTIVERSE.powersets).map((k) => [MARVEL_MULTIVERSE.powersets[k].label, k])
);

MARVEL_MULTIVERSE.movementTypes = {
    run: { label: 'MARVEL_MULTIVERSE.Movement.Run', active: true },
    climb: { label: 'MARVEL_MULTIVERSE.Movement.Climb', active: true },
    swim: { label: 'MARVEL_MULTIVERSE.Movement.Swim', active: true },
    jump: { label: 'MARVEL_MULTIVERSE.Movement.Jump', active: true },
    flight: { label: 'MARVEL_MULTIVERSE.Movement.Flight', active: false },
    glide: { label: 'MARVEL_MULTIVERSE.Movement.Glide', active: false },
    swingline: { label: 'MARVEL_MULTIVERSE.Movement.Swingline', active: false },
    levitation: { label: 'MARVEL_MULTIVERSE.Movement.Levitation', active: false },
};

MARVEL_MULTIVERSE.elements = {
    air: {
        label: 'MARVEL_MULTIVERSE.Element.Air',
        fantasticEffect: 'O alvo é derrubado por uma rodada.',
    },
    earth: {
        label: 'MARVEL_MULTIVERSE.Element.Earth',
        fantasticEffect: 'O alvo se move pela metade da velocidade por uma rodada.',
    },
    electricity: {
        label: 'MARVEL_MULTIVERSE.Element.Electricity',
        fantasticEffect: 'Atordoa o alvo por uma rodada.',
    },
    energy: { label: 'MARVEL_MULTIVERSE.Element.Energy', fantasticEffect: 'Cega o alvo por uma rodada.' },
    fire: { label: 'MARVEL_MULTIVERSE.Element.Fire', fantasticEffect: 'Incendeia o alvo.' },
    force: {
        label: 'MARVEL_MULTIVERSE.Element.Force',
        fantasticEffect: 'O alvo sofre Problema em todas as ações por uma rodada.',
    },
    hellfire: {
        label: 'MARVEL_MULTIVERSE.Element.Hellfire',
        fantasticEffect: 'Divide o dano igualmente entre Saúde e Foco.',
    },
    ice: { label: 'MARVEL_MULTIVERSE.Element.Ice', fantasticEffect: 'Paralisa o alvo por uma rodada.' },
    iron: { label: 'MARVEL_MULTIVERSE.Element.Iron', fantasticEffect: 'Imobiliza o alvo por uma rodada.' },
    sound: { label: 'MARVEL_MULTIVERSE.Element.Sound', fantasticEffect: 'Ensurdece o alvo por uma rodada.' },
    water: {
        label: 'MARVEL_MULTIVERSE.Element.Water',
        fantasticEffect: 'Surpreende o alvo até o final da próxima rodada.',
    },
    toxin: { label: 'MARVEL_MULTIVERSE.Element.Toxin', fantasticEffect: 'O alvo fica envenenado.' },
    chemical: { label: 'MARVEL_MULTIVERSE.Element.Chemical', fantasticEffect: 'O alvo sofre corrosão.' },
    swarm: { label: 'MARVEL_MULTIVERSE.Element.Swarm', fantasticEffect: 'O alvo fica amedrontado.' },
};

MARVEL_MULTIVERSE.teamManeuvers = [
    {
        maneuverType: 'Offensive',
        levels: [
            {
                level: 1,
                cost: '5 de Foco, cada',
                focusCost: 5,
                rankAvg: [1, 2],
                description: 'Todos os membros da equipe recebem Vantagem em qualquer ataque realizado nesta rodada.',
            },
            {
                level: 2,
                cost: '10 de Foco, cada',
                focusCost: 10,
                rankAvg: [3, 4],
                description:
                    'Cada membro da equipe pode rolar novamente todos os dados em qualquer ataque nesta rodada, ficando com o melhor resultado.',
            },
            {
                level: 3,
                cost: '15 de Foco, cada',
                focusCost: 15,
                rankAvg: [5, 6],
                description:
                    'Cada membro da equipe pode transformar seu Dado Marvel em um Sucesso Fantástico em qualquer rolagem de ataque nesta rodada contra alvos de Ranque igual ou superior.',
            },
        ],
    },
    {
        maneuverType: 'Defensive',
        levels: [
            {
                level: 1,
                cost: '5 de Foco, cada',
                focusCost: 5,
                rankAvg: [1, 2],
                description: 'Todos os membros da equipe recebem Redução de Dano 2 nesta rodada.',
            },
            {
                level: 2,
                cost: '10 de Foco, cada',
                focusCost: 10,
                rankAvg: [3, 4],
                description: 'Todos os membros da equipe recebem Redução de Dano 4 nesta rodada.',
            },
            {
                level: 3,
                cost: '15 de Foco, cada',
                focusCost: 15,
                rankAvg: [5, 6],
                description: 'Todos os membros da equipe recebem Redução de Dano 8 nesta rodada.',
            },
        ],
    },
    {
        maneuverType: 'Rally',
        levels: [
            {
                level: 1,
                cost: '5 de Foco, cada',
                focusCost: 5,
                rankAvg: [1, 2],
                description: 'Todas as ações realizadas contra membros da equipe sofrem Problema nesta rodada.',
            },
            {
                level: 2,
                cost: '10 de Foco, cada',
                focusCost: 10,
                rankAvg: [3, 4],
                description:
                    'Cada membro da equipe pode fazer uma rolagem de Recuperação Rápida para Saúde ou Foco, como se tivesse gasto 1 ponto de Karma.',
            },
            {
                level: 3,
                cost: '15 de Foco, cada',
                focusCost: 15,
                rankAvg: [5, 6],
                description:
                    'Um único membro da equipe que tenha sido morto ou despedaçado em batalha é curado para pelo menos Saúde: 0 e Foco: 0.',
            },
        ],
    },
];

MARVEL_MULTIVERSE.statusEffects = [
    { id: 'dead', name: 'MARVEL_MULTIVERSE.Status.Dead', img: 'icons/svg/skull.svg' },
    { id: 'unconscious', name: 'MARVEL_MULTIVERSE.Status.Unconscious', img: 'icons/svg/unconscious.svg' },
    { id: 'prone', name: 'MARVEL_MULTIVERSE.Status.Prone', img: 'icons/svg/falling.svg' },
    { id: 'stunned', name: 'MARVEL_MULTIVERSE.Status.Stunned', img: 'icons/svg/daze.svg' },
    { id: 'blind', name: 'MARVEL_MULTIVERSE.Status.Blinded', img: 'icons/svg/blind.svg' },
    { id: 'deafened', name: 'MARVEL_MULTIVERSE.Status.Deafened', img: 'icons/svg/deaf.svg' },
    { id: 'paralyzed', name: 'MARVEL_MULTIVERSE.Status.Paralyzed', img: 'icons/svg/paralysis.svg' },
    { id: 'pinned', name: 'MARVEL_MULTIVERSE.Status.Pinned', img: 'icons/svg/net.svg' },
    { id: 'grabbed', name: 'MARVEL_MULTIVERSE.Status.Grabbed', img: 'icons/svg/anchor.svg' },
    { id: 'ablaze', name: 'MARVEL_MULTIVERSE.Status.Ablaze', img: 'icons/svg/fire.svg' },
    { id: 'frightened', name: 'MARVEL_MULTIVERSE.Status.Frightened', img: 'icons/svg/terror.svg' },
    { id: 'surprised', name: 'MARVEL_MULTIVERSE.Status.Surprised', img: 'icons/svg/hazard.svg' },
    { id: 'invisible', name: 'MARVEL_MULTIVERSE.Status.Invisible', img: 'icons/svg/invisible.svg' },
    { id: 'bleeding', name: 'MARVEL_MULTIVERSE.Status.Bleeding', img: 'icons/svg/blood.svg' },
    { id: 'demoralized', name: 'MARVEL_MULTIVERSE.Status.Demoralized', img: 'icons/svg/downgrade.svg' },
    { id: 'shattered', name: 'MARVEL_MULTIVERSE.Status.Shattered', img: 'icons/svg/ice-aura.svg' },
];

// Core Rulebook p. 39–41: Plowing Through Things & Objects Reference
MARVEL_MULTIVERSE.plowingThresholds = [
    { name: 'Janela / Vidro Comum', damage: 5, notes: 'Quebra facilmente com impacto ou arremesso.' },
    { name: 'Toldo / Porta Comum', damage: 10, notes: 'Madeira leve, porta residencial ou toldo.' },
    { name: 'Parede Interna', damage: 20, notes: 'Drywall, divisória ou alvenaria leve.' },
    { name: 'Parede Externa', damage: 40, notes: 'Concreto, tijolo reforçado ou fachada.' },
];

MARVEL_MULTIVERSE.sizeEffects = {
    microscopic: {
        name: 'Efeitos: Microscópico',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'microscopic',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: 5,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: 5,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    miniature: {
        name: 'Efeitos: Miniatura',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'miniature',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: 4,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: 4,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    tiny: {
        name: 'Efeitos: Minúsculo',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'tiny',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: 3,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: 3,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    little: {
        name: 'Efeitos: Pequeno',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'little',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: 2,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: 2,
            },
            {
                key: 'prototypeToken.width',
                mode: 1,
                value: 0.25,
            },
            {
                key: 'prototypeToken.height',
                mode: 1,
                value: 0.25,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    small: {
        name: 'Efeitos: Pequeno (Small)',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'small',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: 1,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: 1,
            },
            {
                key: 'system.movement.run.value',
                mode: 2,
                value: -1,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    average: {
        name: 'Efeitos: Médio',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'average',
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    big: {
        name: 'Efeitos: Grande',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'big',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: -1,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: -1,
            },
            {
                key: 'system.reach',
                mode: 5,
                value: 2,
            },
            {
                key: 'system.movement.run.value',
                mode: 2,
                value: 1,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    huge: {
        name: 'Efeitos: Enorme',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'huge',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: -2,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: -2,
            },
            {
                key: 'system.reach',
                mode: 5,
                value: 5,
            },
            {
                key: 'system.movement.run.value',
                mode: 1,
                value: 5,
            },
            {
                key: 'system.abilities.mle.damageMultiplier',
                mode: 2,
                value: 2,
            },
            {
                key: 'prototypeToken.width',
                mode: 1,
                value: 5,
            },
            {
                key: 'prototypeToken.height',
                mode: 1,
                value: 5,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    gigantic: {
        name: 'Efeitos: Colossal',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'gigantic',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: -3,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: -3,
            },
            {
                key: 'system.reach',
                mode: 5,
                value: 20,
            },
            {
                key: 'system.movement.run.value',
                mode: 1,
                value: 20,
            },
            {
                key: 'system.abilities.mle.damageMultiplier',
                mode: 2,
                value: 4,
            },
            {
                key: 'prototypeToken.width',
                mode: 1,
                value: 20,
            },
            {
                key: 'prototypeToken.height',
                mode: 1,
                value: 20,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    titanic: {
        name: 'Efeitos: Titânico',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'titanic',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: -4,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: -4,
            },
            {
                key: 'system.reach',
                mode: 5,
                value: 80,
            },
            {
                key: 'system.movement.run.value',
                mode: 1,
                value: 80,
            },
            {
                key: 'system.abilities.mle.damageMultiplier',
                mode: 2,
                value: 6,
            },
            {
                key: 'prototypeToken.width',
                mode: 1,
                value: 80,
            },
            {
                key: 'prototypeToken.height',
                mode: 1,
                value: 80,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
    gargantuan: {
        name: 'Efeitos: Gigantesco',
        disabled: false,
        changes: [
            {
                key: 'system.size',
                mode: 5,
                value: 'gargantuan',
            },
            {
                key: 'system.abilities.mle.defense',
                mode: 2,
                value: -5,
            },
            {
                key: 'system.abilities.agl.defense',
                mode: 2,
                value: -5,
            },
            {
                key: 'system.reach',
                mode: 5,
                value: 320,
            },
            {
                key: 'system.movement.run.value',
                mode: 1,
                value: 320,
            },
            {
                key: 'system.abilities.mle.damageMultiplier',
                mode: '2',
                value: '8',
            },
            {
                key: 'prototypeToken.width',
                mode: 1,
                value: 320,
            },
            {
                key: 'prototypeToken.height',
                mode: 1,
                value: 320,
            },
        ],
        description: '',
        transfer: true,
        statuses: [],
        flags: {},
    },
};

// ASCII Artwork
MARVEL_MULTIVERSE.ASCII = `
=ccccc,      ,cccc       ccccc      ,cccc,  ?$$$$$$$,  ,ccc,   -ccc
:::"$$$$bc    $$$$$     ::'$$$$$c,  : $$$$$c':"$$$$???''."$$$$c,:'?$$c
'::::"?$$$$c,z$$$$F     ':: ?$$$$$c,':'$$$$$h':'?$$$,' :::'$$$$$$c,"$$h,
  '::::."$$$$$$$$$'    ..,,,:"$$$$$$h, ?$$$$$$c':"$$$$$$$b':"$$$$$$$$$$$c
    '::::"?$$$$$$    :"$$$$c:'$$$$$$$$d$$$P$$$b':'?$$$c : ::'?$$c "?$$$$h,
      ':::.$$$$$$$c,'::'????":'?$$$E"?$$$$h ?$$$.':?$$$h..,,,:"$$$,:."?$$$c
        ': $$$$$$$$$c, ::''  :::"$$$b '"$$$ :"$$$b':'?$$$$$$$c''?$F ':: "::
          .,$$$$$"?$$$$$c,    ':::"$$$$.::"$.:: ?$$$.:.???????" ':::  ' '''
          'J$$$$P'::"?$$$$h,   ':::'?$$$c'::'':: .:: : :::::''   '
        :,$$$$$':::::'?$$$$$c,  ::: "::  ::  ' ::'   ''
        .'J$$$$F  '::::: .::::    ' :::'  '
      .: ???):     ':: :::::
      : :::::'        '
        ''
`;
