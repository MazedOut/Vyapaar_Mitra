// OWNER: Tirth (apps/web). Original character-grid pixel art definitions (palette uses semantic CSS tokens).

export interface PixelGridDef {
  rows: string[];
  colorVars: Record<string, string>;
}

// 24x34 blooming Indian marigold (genda) flower with stem & leaves
export const MARIGOLD_GRID: PixelGridDef = {
  rows: [
    '.........222222.........',
    '.......2111111112.......',
    '.....21122222222112.....',
    '....2121133333311212....',
    '...212131122221131212...',
    '..21213121111112131212..',
    '..12131213333331213121..',
    '.2121312312222132131212.',
    '.1213123121111213213121.',
    '.1213123121331213213121.',
    '.1213123121331213213121.',
    '.2121312312222132131212.',
    '..12131213333331213121..',
    '..21213121111112131212..',
    '...212131122221131212...',
    '....2121133333311212....',
    '.....21122222222112.....',
    '.......3111111113.......',
    '.........333333.........',
    '..........LSSL..........',
    '..........LSSL..........',
    '...........SS...........',
    '......LLL..SS..LLL......',
    '....LLLLLL.SS.LLLLLL....',
    '...LLGGLGLLSSLLGLGGLL...',
    '....LLLLLL.SS.LLLLLL....',
    '......LLL..SS..LLL......',
    '...........SS...........',
    '..........LSSL..........',
    '.........LLSSLL.........',
    '........LL.SS.LL........',
    '...........SS...........',
    '...........SS...........',
    '..........SSSS..........',
  ],
  colorVars: {
    '1': '--art-petal-1',
    '2': '--art-petal-2',
    '3': '--art-petal-3',
    L: '--art-leaf',
    G: '--art-stem',
    S: '--art-stem',
  },
};

// Small 14x14 marigold bud motif for empty states
export const BUD_GRID: PixelGridDef = {
  rows: [
    '.....2222.....',
    '...21122112...',
    '..2123333212..',
    '..1231221321..',
    '..1231111321..',
    '..2123333212..',
    '...31122113...',
    '.....3333.....',
    '......SS......',
    '...LL.SS.LL...',
    '..LLGLSSGLLL..',
    '...LL.SS.LL...',
    '......SS......',
    '.....SSSS.....',
  ],
  colorVars: {
    '1': '--art-petal-1',
    '2': '--art-petal-2',
    '3': '--art-petal-3',
    L: '--art-leaf',
    G: '--art-stem',
    S: '--art-stem',
  },
};

// Small 14x14 lit earthen diya motif for empty states
export const DIYA_GRID: PixelGridDef = {
  rows: [
    '......2.......',
    '.....222......',
    '.....212......',
    '....21112.....',
    '.....111......',
    '......3.......',
    '.333333333333.',
    '33111111111133',
    '.311333333113.',
    '..3333333333..',
    '...33333333...',
    '....333333....',
    '..............',
    '..............',
  ],
  colorVars: {
    '1': '--art-gold',
    '2': '--art-glow',
    '3': '--art-petal-3',
  },
};

// Small 14x14 khata notebook motif for empty states
export const NOTEBOOK_GRID: PixelGridDef = {
  rows: [
    '..KKKKKKKKKK..',
    '..KPPPPPPPPK..',
    '..KP333333PK..',
    '..KPPPPPPPPK..',
    '..KPAAAAAAK..',
    '..KPPPPPPPPK..',
    '..KP111111PK..',
    '..KPPPPPPPPK..',
    '..KP111111PK..',
    '..KPPPPPPPPK..',
    '..KP1111PKPK..',
    '..KPPPPPP22K..',
    '..KPPPPPPPPK..',
    '..KKKKKKKKKK..',
  ],
  colorVars: {
    K: '--art-ink',
    P: '--art-paper',
    A: '--accent-border',
    '1': '--hairline',
    '2': '--art-gold',
    '3': '--due',
  },
};
