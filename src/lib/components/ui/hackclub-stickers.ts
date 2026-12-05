// Hack Club Sticker Catalog snapshot from https://stickers.hackclub.com/api/stickers (non-sheet stickers).

export interface HackClubSticker {
	id: number;
	slug: string;
	name: string;
	cdnUrl: string;
	artist?: string;
	event?: string;
	shiny?: boolean;
}

export const HACKCLUB_STICKERS: HackClubSticker[] = [
	{
		id: 49099846,
		slug: 'mrt',
		name: 'MRT',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-7308-79a5-b98f-9069c8c7c3ee/eYZJsbpHqEzdJvOHJbkknDLP9G-54UgLt5k4qGZDvy4'
	},
	{
		id: 49099847,
		slug: 'trashbeard',
		name: 'Trashbeard',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-5028-7f36-aab8-89f22e8ad348/8vDDsHlYHuYjqLORvS2y6mkL577OQ7Xhegfbesf1Wzo',
		artist: '@bunnyguy',
		event: 'High Seas'
	},
	{
		id: 49099848,
		slug: 'boba-drops',
		name: 'Boba Drops',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-9c86-70a5-a7b8-5dee27b5f67b/gV2GrpOYYMktbS1RCYmwyzH4G5uEdyzxv0aWYXuhvKc',
		artist: '@acon',
		event: 'Boba Drops'
	},
	{
		id: 49099849,
		slug: 'orpheus-skateboarding-pcb',
		name: 'Orpheus Skateboarding PCB',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-9db8-7606-8cab-ac3b8eeb87cb/cBS1YqheXJ1rhOgWfBbTkjmEYBWXLj4KehT2F-kBDkU',
		event: 'Onboard'
	},
	{
		id: 49099850,
		slug: 'ai-safety-meme',
		name: 'AI Safety Meme',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-622e-7a7b-9119-cd647ecff77a/Jij4KiSr4VPXBU6gr3wFEHAAva3sx3nXGDGoOSrfSUw',
		artist: '@Nicky Case'
	},
	{
		id: 49099851,
		slug: 'game-lab-flask',
		name: 'Game Lab Flask',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-e015-761b-a6dc-1722e4554b1f/RvgAgB8PGK9tLzE5w6sKI2e3V8OnEYNwN5tdwtDwTb4',
		event: 'Game Lab'
	},
	{
		id: 49099852,
		slug: 'juice-ticket',
		name: 'Juice Ticket',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-fa9b-7645-891f-14e5fa53773a/X6OE-AbFR9MYaiRb9cUGxMJXGnW_BWthMkIMpernl9Y',
		artist: '@kl',
		event: 'Juice'
	},
	{
		id: 49099853,
		slug: 'log-on',
		name: 'Log On',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-5511-734a-9189-82c010c4ee51/s5k0qnNGjz0xHT-kMI4PWpYuuMHoNlNkyKferHn-ZZM',
		shiny: true
	},
	{
		id: 49099855,
		slug: 'aaaaaaaapheus',
		name: 'AAAAAAAApheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-ddb3-7b98-8e81-431935f8f77e/UqE_q1WfU83SD3qP7oznndKO6F9Nv25PkfHpgF8UBc0',
		artist: '@ren',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099856,
		slug: 'zephyr',
		name: 'Zephyr',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-5ffd-7de3-8335-f3adbc3cc6bb/lA6aEiCwhbvfgruXUNUJ3qPRvJNDC0gWiIlznUoxbCg',
		artist: '@msw',
		event: 'Hacker Zephyr'
	},
	{
		id: 49099857,
		slug: 'sticky-holidays-day-7',
		name: 'Sticky Holidays - Day 7',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-3098-7be7-9dd0-2a400397c3ae/FBcVQczrX-WCU5IFFmE3i9ZOZoXVM2JXvkJMvI7_ofc',
		artist: '@KittyCat',
		event: 'Sticky Holidays'
	},
	{
		id: 49099858,
		slug: 'construct-orpheus',
		name: 'Construct Orpheus',
		cdnUrl: 'https://cdn.hackclub.com/01a2318a-9bb8-7d84-abd6-9b266230aacd/construct2.png',
		artist: '@KittyCat',
		event: 'Construct'
	},
	{
		id: 49099859,
		slug: 'drake',
		name: 'Drake',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-b2f2-7daf-832f-90df3b78e4eb/TItCSknK9qP-XN9oCqAz6kkwVdjDarWU8468JgO1osM',
		artist: '@msw'
	},
	{
		id: 49099860,
		slug: 'milkyway-coin',
		name: 'Milkyway Coin',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-5094-7a9f-9c91-a1da4b32e1d2/hMpF0hPFe9h08lgVzFGANVukwI0HdHiiyBG46rDVR5E',
		artist: '@tongyu',
		event: 'Milkyway'
	},
	{
		id: 49099861,
		slug: 'epoch-among-us',
		name: 'Epoch Among Us',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-c344-7814-9b0e-545a8bcbdbb9/tMGXONnWI7HlTo_rQyGEm_6EYrB0qZX6NACfU7pKEMo',
		event: 'Epoch'
	},
	{
		id: 49099862,
		slug: 'onboard-holographic',
		name: 'OnBoard Holographic',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-87d6-7d0b-a68e-aa6e30c877dd/QWJgU8qcOGvDDeSgINe3CozIqojbV-BcD_Wzcw8dhGs',
		artist: '@acon',
		event: 'Onboard',
		shiny: true
	},
	{
		id: 49099863,
		slug: 'undertale',
		name: 'Undertale',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-5328-7180-871a-de18bbc5270e/lywHE0oLCvwUT6nrk-nd08O6AjP7XBN0VfMip8cQXjk',
		artist: '@msw'
	},
	{
		id: 49099864,
		slug: 'midnight-detective-crow',
		name: 'Midnight Detective Crow',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-bfed-7ca3-9407-0d7e4f2ed99f/CsJtVCGzwViWK0hsYRInsmIG3I7_hBGeZA0SUj3h32Q',
		event: 'Midnight'
	},
	{
		id: 49099865,
		slug: 'sticky-holidays-day-6',
		name: 'Sticky Holidays - Day 6',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-2d41-707c-82b9-2cb423618476/2mh2oeBpPw8KkMLSyR7vkGGHB5kTTrsE8aQf5tap3pw',
		artist: '@froppii',
		event: 'Sticky Holidays'
	},
	{
		id: 49099866,
		slug: 'midnight-kitten',
		name: 'Midnight Kitten',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-cbc1-726a-a51d-490ef71d9b1e/qZlDD2fKVSde2msLTemIwSYe18Gki64GbB3mN2DYhnA',
		artist: '@hherby',
		event: 'Midnight'
	},
	{
		id: 49099867,
		slug: 'hack-club-hq',
		name: 'Hack Club HQ',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-e75c-7147-b80f-91085e125238/-zuH2L68zlVoAgPPUnfLBNg_gqB4aN4R2B3Fq5sSr7c',
		artist: 'Rachel Albert'
	},
	{
		id: 49099869,
		slug: 'where-are-we',
		name: 'Where are we?!',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-a7e5-7243-a2d5-b00e3892f92f/plwTidMBheiW1wa_9XBuXZ2fUfGDVcAG0b4GXP-JSb0',
		artist: '@ToxicStarfall',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099870,
		slug: 'agate-head-patch',
		name: 'Agate Head Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-2c34-79a2-8744-0814cad4a4b5/TwbSxjRMSnyKzCtnbjHSN_Jptk2XXXOOWVupcpTiGE4',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49099871,
		slug: 'cobalt-head-patch',
		name: 'Cobalt Head Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-2fe3-79c9-8001-2f97db51f087/YmDKnLLL4zI0wFeh0kPJw8oVsPjECREhvCM4GJ0RFjo',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49099872,
		slug: 'entropy-yuri',
		name: 'Entropy Yuri',
		cdnUrl: 'https://cdn.hackclub.com/01a164c1-01a3-74bc-a48e-7d8f04a2992b/07-02-2026-1211.png',
		artist: '@bunnyguy',
		event: 'Entropy'
	},
	{
		id: 49099873,
		slug: 'crystal-lode',
		name: 'Crystal-lode',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-baeb-74fc-b24c-a7e19ff4bc1d/k7RcagN6uwHYAw7pRABvOY7XsPka2wx7W_l-3vMIrRc',
		artist: '@KittyCat',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099874,
		slug: 'skullpup-boba',
		name: 'Skullpup Boba',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-e3b1-7f9f-ae10-ce24f6270851/3ziK9V5dKzWmFvBVpIWn6IfhVYLkJSILMKsuIhB5UME',
		artist: '@vivian + @acon',
		event: 'Apocalypse'
	},
	{
		id: 49099875,
		slug: 'pathfinder-map',
		name: 'Pathfinder Map',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-fde0-7b01-813f-bfdde1d01d8f/vkJV8QnhEIFbzvdgJ3Dnu2VHvn_usdJRf_mzC1gsiDo',
		event: 'Pathfinder'
	},
	{
		id: 49099876,
		slug: 'epoch-h',
		name: 'Epoch H',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-cab7-7b22-a9d6-9c8111825923/SeGNd0OaPjhU1mhxmpOAVNSUa4XlqRPy6ipPJ836OTo',
		event: 'Epoch'
	},
	{
		id: 49099877,
		slug: 'hack-cola',
		name: 'Hack Cola',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-eaf5-711f-9196-c3b5021c5b4f/ZLdwcaB7eVfe6fScCgfdfSWY-XLvp5Ido9JCV4wW8Lw',
		artist: '@msw'
	},
	{
		id: 49099878,
		slug: 'jetlag',
		name: 'Jetlag',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-4849-7349-836a-fd806223448c/JzJCUMJV4tU-TbCQcLm4kbKXiVTdRaj3n0nhaC1O5RQ'
	},
	{
		id: 49099879,
		slug: 'semicolon',
		name: 'Semicolon',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-cafa-7b66-af94-134d9c89eb99/151zBGlGKd2y_I94ov5YWvP-VDVbJle1DUkbm_hfwWk'
	},
	{
		id: 49099880,
		slug: 'i-heart-hc',
		name: 'I Heart HC',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-3e08-7d53-bb75-2aa0ad8be32d/xitxFr3nBNB6PnAY3zOFdlN6QI_L8H90zm5zYxWYHBg'
	},
	{
		id: 49099882,
		slug: 'sticky-holidays-day-15',
		name: 'Sticky Holidays - Day 15',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-1ada-70a1-8ef8-326b0f5cbc0b/edG2tbZfo0EY7XkPTyjkmcYDMWpif0nm0BGg-cIoaOI',
		artist: '@acon',
		event: 'Sticky Holidays'
	},
	{
		id: 49099883,
		slug: 'sarvesh',
		name: 'Sarvesh',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-9e18-7bf1-8627-9a5821e1d7b1/QCKa0fAujKqPQGLXb9ft8yXuUFwA_8jx9GwHg4Ss2FY',
		artist: 'Rachel Albert'
	},
	{
		id: 49099884,
		slug: 'license-plate',
		name: 'License Plate',
		cdnUrl: 'https://cdn.hackclub.com/019e1f72-c148-7a05-9935-6c68eddaa6ad/02-27-2026-2258.png',
		artist: '@bunnyguy'
	},
	{
		id: 49099885,
		slug: 'boborpheus',
		name: 'BobOrpheus ',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-cbe0-75fb-aef2-64020a41f1a7/xihteITnS80J726Mzg8LlMlzkwROdMtFuH92mI1ttFE',
		artist: '@candy',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099886,
		slug: 'ship',
		name: 'Ship',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-cefd-7709-8847-965585c503c7/meAIaSakoD5e2i0L1sqxuoOC1GNDw0LMMGZSWvgM6hU',
		artist: '@msw',
		event: 'Flagship'
	},
	{
		id: 49099887,
		slug: 'orpheus-last-place',
		name: 'Orpheus Last Place',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-99b4-7d82-8636-b3e14cb7d985/SXLMzAOTx7hA7ip3Ov-MckneO96uYsRGv4TV01ZxRCg',
		artist: '@msw'
	},
	{
		id: 49099888,
		slug: 'sticky-holidays-day-4',
		name: 'Sticky Holidays - Day 4',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-2618-7350-9a2c-737f36a7f283/6xOz4GB55MB4SJofh_VAjbmdqF-57w4qSlXFNaZHNd4',
		artist: '@kestrel',
		event: 'Sticky Holidays'
	},
	{
		id: 49099889,
		slug: 'orpheus-goes-to-first-robotics',
		name: 'Orpheus Goes To FIRST Robotics',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-95fb-7021-8b16-6ee74dea0eb0/1P5w2QN8fFWOREHNYR6uSikMSPe4NmvCgeSiz4uTeKU',
		artist: '@msw',
		event: 'Hack Club x FIRST'
	},
	{
		id: 49099890,
		slug: 'nyc',
		name: 'NYC',
		cdnUrl: 'https://cdn.hackclub.com/01a16466-c183-700f-9f71-bf0c2f7e5d44/image%20(46).png',
		artist: '@kat',
		event: 'Hack Club: The Game'
	},
	{
		id: 49099891,
		slug: 'athena-sparkles',
		name: 'Athena Sparkles',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b7-67be-7262-9a80-5f3ac91961e7/5770af21-5247-4152-b16f-fa1e61abe159.png',
		artist: '@neptvisme',
		event: 'Athena Award'
	},
	{
		id: 49099893,
		slug: 'adobe',
		name: 'Adobe',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-5ad0-7372-8e59-bcb047998ce5/4YzF4eQvlPZZwFHoc4rlvzhdfAdNdQxMIY5I9hFesYY'
	},
	{
		id: 49099894,
		slug: '3am-sleeping',
		name: '3am Sleeping',
		cdnUrl: 'https://cdn.hackclub.com/01a230e3-0572-77db-913d-82b5046e85ff/3am_c.png',
		artist: '@Artby',
		event: '3am'
	},
	{
		id: 49099895,
		slug: 'pixel-orange',
		name: 'Pixel Orange',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-266d-7a86-b6ab-2f1bca260fcd/2vqnB5O5IsDrslBNyhHJWsS2AxlFbUPou-vJIbz16UU',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49099896,
		slug: 'hackers-assemble',
		name: 'Hackers Assemble!',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-0511-7252-83c6-7906e28c3651/5tJ7x8IxhWUOaanMyPWUr7mN5QzQD71SNZgTf3CxdpY',
		artist: '@msw'
	},
	{
		id: 49099897,
		slug: 'love-gaming',
		name: 'Love Gaming',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-625a-7566-ac49-e3ff9cc7e7e7/5tAB5vesGr4x6LYODQxmZGYFi7yzyiJH_458DBl9ZRo',
		artist: '@tongyu',
		event: 'Roulette'
	},
	{
		id: 49099898,
		slug: '2020-storm-the-hack',
		name: '2020 Storm The Hack',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-501f-75fd-98eb-07ae364efd56/Vy9VxPKSNTK9xNRaU6bnK9MucD7kkgjMyePimBA0wtA',
		artist: '@msw',
		event: 'Covid Command Center'
	},
	{
		id: 49099899,
		slug: 'epoch-bubbly',
		name: 'Epoch Bubbly',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-c6c8-7421-863d-a53de850b804/XnoP3rJ0FNiRWWGTwNSmpPFJgD0RIir4UKQ92tCIVM8',
		event: 'Epoch'
	},
	{
		id: 49099900,
		slug: 'my-name-is-nametag',
		name: 'My Name Is Nametag',
		cdnUrl: 'https://cdn.hackclub.com/019e14f7-4acc-7b9a-8cb0-ec1b26ba3643/sticker.png',
		artist: '@froppii'
	},
	{
		id: 49099901,
		slug: 'hackhackclub',
		name: 'HackHackClub',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-0962-7e5e-9d94-a5e4cb4c0a9e/ZyFU-oJigOC3pcGn_2ZRFi98kSnLmjaMW_39WJAcqNw'
	},
	{
		id: 49099902,
		slug: 'summer-of-making',
		name: 'Summer Of Making',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-3e0f-711a-813d-f53de8051445/ORBpcN_yNA3v9VpPdCa_pQKMFVQEWYnS1dTVxvThLvQ',
		event: '2020 Summer of Making'
	},
	{
		id: 49099903,
		slug: 'scheming',
		name: 'Scheming',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-fdd8-7196-8ec1-6f2277c09ff6/9xvL1fyguCJf75k-f7tsRnU-I3BuVCOZYZv0Mn9PHfM',
		event: 'Juice'
	},
	{
		id: 49099904,
		slug: 'heidi-over-the-moon',
		name: 'Heidi Over The Moon',
		cdnUrl: 'https://cdn.hackclub.com/019e9033-2e34-7671-9469-fa12ac1b862d/ks1.png',
		artist: '@ItsKareem'
	},
	{
		id: 49099905,
		slug: 'soap',
		name: 'Soap',
		cdnUrl: 'https://cdn.hackclub.com/01a230fb-b63b-7aa8-bb2d-cbbbc2b5eb0d/soap_winner.png',
		artist: 'string lights and candy canes',
		event: 'Soap'
	},
	{
		id: 49099906,
		slug: 'sticky-holidays-day-2',
		name: 'Sticky Holidays - Day 2',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-1e7a-7949-ab62-7004ba6f9924/hR1tvHwhOmdynrc05slMGDP84IEGPWiKkqautuPQEtY',
		artist: '@kestrel',
		event: 'Sticky Holidays'
	},
	{
		id: 49099907,
		slug: 'orpheus-train',
		name: 'Orpheus Train',
		cdnUrl: 'https://cdn.hackclub.com/01a16469-4e8f-78c4-bae6-cc74f687ca79/HCTG-Train-Liberty.png',
		artist: '@jovieee',
		event: 'Hack Club: The Game'
	},
	{
		id: 49099908,
		slug: 'nest-hatched-smolpheus',
		name: 'Nest Hatched Smolpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-7fdb-700a-8fe5-c0d3b5195538/wwW8TpeXYvDe1JJ2ZuhJvhdFki3YRA9_garbc7Du5n8',
		event: 'Nest'
	},
	{
		id: 49099909,
		slug: 'hackaccino',
		name: 'Hackaccino',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-0091-7a0d-a6a9-55ddf2360ee5/NDZsKmqxOxW526nzL6OCLUQkI_cwhbQH_jwVua2Aj-g',
		event: 'Hackaccino'
	},
	{
		id: 49099910,
		slug: 'macintosh',
		name: 'Macintosh',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-6891-7e2f-94e7-7ae12c005aa0/kUZDRDYxRQYj81Y58kQx2IGDXuSCAj1HJmtkRtSPMU8'
	},
	{
		id: 49099912,
		slug: 'bottle-caps',
		name: 'Bottle Caps',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-a0bf-7ffa-86d2-da26a9fc8d18/r5IX5SElyvRXVpgDmIEWlWxpVzI03EHcnRwlXW2LSTg'
	},
	{
		id: 49099913,
		slug: 'ai-safety-campfire',
		name: 'AI Safety Campfire',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b1-5927-7297-a2a3-ea92e360297d/7e09571a-cf95-4016-aba8-6a6e775eed75.png',
		artist: '@Nicky Case'
	},
	{
		id: 49099914,
		slug: 'horizon-patch',
		name: 'Horizon Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-370d-7dd5-8758-4d46d98e8faf/IsKB1181qGABtg8sZxghHe2D5LwMKNcYB8dwiUQj9Xk',
		event: 'Horizon'
	},
	{
		id: 49099915,
		slug: 'scared-heidi',
		name: 'Scared Heidi',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-c32f-7ccf-a4fa-68e4260f854a/RSFlhVo5tOAFsI8VYUXHNvWeRiLkaZN-WS_oLa7jJ6g',
		artist: '@msw',
		event: 'Spooky Boba'
	},
	{
		id: 49099916,
		slug: 'juice-plum',
		name: 'Juice Plum',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-ef2a-77af-8e72-42e2e764e7ad/6MammPdbENLe1NP5qMGkcke0GbM4cSlMOzdtGh4_qA8',
		artist: '@kl',
		event: 'Juice'
	},
	{
		id: 49099917,
		slug: 'siege-week-9',
		name: 'Siege Week 9',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-7c3d-751e-9b2a-2cb3c60d44cd/Hgchr6wqr_i9TV8jTfPR4tLdrw_i7Bv41amLrTo8NXQ',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49099918,
		slug: 'juice-pomelo',
		name: 'Juice Pomelo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-f2da-71c2-86a3-aa6727933ffe/JYYApNzKAvhus-w9-alMZnAkRC2cwlvljouBhHL-4c8',
		artist: '@kl',
		event: 'Juice'
	},
	{
		id: 49099919,
		slug: 'heidi-star-stamp',
		name: 'Heidi Star Stamp',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-45f7-7316-8fcb-3f36bea26fd7/nxCaGMydKohrTFDZ5uSqc0BMwe6eSX9-_9nUHpkGm6I',
		artist: '@tongyu',
		event: 'Milkyway'
	},
	{
		id: 49099920,
		slug: 'inside',
		name: 'Inside',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-44d5-7dff-a0ac-98a3be898a20/mhABU_nGcch7Baek8TdOGxLTZzi0l8oiBBlweCJfKT8',
		shiny: true
	},
	{
		id: 49099921,
		slug: 'hack-strikes-back',
		name: 'Hack Strikes Back',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-f8c6-7757-9db5-25b9fd69de27/qngN5EZVwhtbWnQD5qF85K2aFjHtZgC_VQbzaKcQ2No',
		artist: '@msw'
	},
	{
		id: 49099922,
		slug: 'hijack',
		name: 'Hijack',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-e14c-77f9-8f4e-83e5fefbc582/bljV5w1mK6fG4XSFEeoDGGL3QDZOHwMZZURXf_mcYes',
		artist: '@KittyCat',
		event: 'Hijack'
	},
	{
		id: 49099923,
		slug: 'hack-svelte',
		name: 'Hack Svelte',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-09c5-7637-9abb-e37a71609d21/5EULNsWJQLRXlZCk1670VmoJZ-qvJi8gmuXa5W8KK0I',
		event: 'Smelte'
	},
	{
		id: 49099924,
		slug: 'siege-week-12',
		name: 'Siege Week 12',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-8a76-79b7-a7f4-7afac88535ee/PD7H-mGiYuChixc3DFEcO-sa3GoCMzbchl9Lr8FRWP0',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49099925,
		slug: 'hack-ramen-sticker',
		name: 'Hack Ramen Sticker',
		cdnUrl: 'https://cdn.hackclub.com/019ea900-4238-74b6-967e-203afad2d054/Hack_Ramen_Sticker.png',
		artist: '@candy'
	},
	{
		id: 49099926,
		slug: 'stardance-comet',
		name: 'Stardance Comet',
		cdnUrl: 'https://cdn.hackclub.com/01a23314-6110-7d28-baa2-7950ec66c405/sd_chicken4.png',
		artist: '@Mr.Chicken',
		event: 'Stardance'
	},
	{
		id: 49099927,
		slug: 'kawaii-hack-club',
		name: 'Kawaii Hack Club',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-513b-7efa-a4bb-0aebcfb397b7/3wqTb6Vzcjd7HVEovqW7zn7CM7RMwBf-u1nL_eGpR9M'
	},
	{
		id: 49099928,
		slug: 'emergency-meeting',
		name: 'Emergency Meeting',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-bb26-7814-a6b0-28f26f8d8da6/pbVolzra5jdSOpAXpNe36UFa2joqRoUc0QRmstKt_O4',
		artist: '@msw'
	},
	{
		id: 49099929,
		slug: 'wrangler-roses',
		name: 'Wrangler Roses',
		cdnUrl: 'https://cdn.hackclub.com/01a22f4d-58e7-7f6a-bd38-e458ba0f0344/wrangler_sticker1.png',
		artist: '@bunnyguy',
		event: 'Wrangler'
	},
	{
		id: 49099930,
		slug: 'swiss-miss',
		name: 'Swiss Miss',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-416c-73a6-912d-c032ec2edb42/vkM0MSnzCwRIlHeKTmDUWYLKGETzVldQAwCriwfgTQU'
	},
	{
		id: 49099931,
		slug: 'cerberus-on-laptop',
		name: 'Cerberus on Laptop',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-af12-7a98-9696-d179d7c69e90/TNpV9bKW2YUFQxmZj3D1e0iSX6lz--KFzIULrJClono',
		artist: '@Ruby',
		event: 'Undercity'
	},
	{
		id: 49099932,
		slug: 'bmo',
		name: 'BMO',
		cdnUrl: 'https://cdn.hackclub.com/019e9033-4563-7155-a092-291d667f4319/ks3.png',
		artist: '@ItsKareem'
	},
	{
		id: 49099933,
		slug: 'heipheus-chair',
		name: 'Heipheus Chair',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-da53-71ff-8787-8263d13f3a73/_S9sH8fUsQDAxPhik0ke01jhXeCY91xJ8Kt1S_jnwL8',
		artist: '@bunnyguy',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099934,
		slug: 'heidi-chips',
		name: 'Heidi Chips',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-5c8c-727b-baf6-615f5d330e73/DEjsMEDbH0NgLzHQaae9bQo2PWgji4YAoBLCvF-HFXc',
		artist: '@tongyu',
		event: 'Roulette'
	},
	{
		id: 49099935,
		slug: 'hcb-dark',
		name: 'Hcb (Dark)',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-1425-7484-8178-df3902864c38/ttsVMfL8HugVK_wyvDm3meMW9m_pP1Vsn191Z-aWHbg',
		event: 'HCB'
	},
	{
		id: 49099936,
		slug: 'island-memories',
		name: 'Island Memories',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-be53-7a07-947d-64ecac3f7a76/5J6mj-Vv8TUckgffSLzE3JfOT1r24hW2nQy32NbPplA',
		artist: '@Aanya',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099937,
		slug: 'juice-drink',
		name: 'Juice Drink',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-3223-7023-a3d3-5b767cf50c61/n9Fdod5XHsv83GJUtOJYoA5gJtHE2jYvon66s4hvo28',
		event: 'Juice'
	},
	{
		id: 49099938,
		slug: 'airlines',
		name: 'Airlines',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-664a-745f-b62a-27dec7e0b2db/TB4xpI-OBi6Yb_fcd5D1ql5ucYCAN7s6kX2v5cmf8dg',
		artist: '@sampoder'
	},
	{
		id: 49099940,
		slug: 'lifering-orph',
		name: 'Lifering Orph',
		cdnUrl: 'https://cdn.hackclub.com/019df959-cb5d-73e6-b9d4-15d301400b41/sticker.png',
		artist: '@acon'
	},
	{
		id: 49099941,
		slug: 'siege-week-8',
		name: 'Siege Week 8',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-7506-7774-a1b1-b300dac74c34/2WalcOzdbo2d1B6btlW3-qIPQUiRGNF_hc8rh9VI6xM',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49099942,
		slug: 'sticky-holidays-day-11',
		name: 'Sticky Holidays - Day 11',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-097d-76ef-b979-354534b21dde/_ljX8kYknoialfHtCHKCkV_Oo5xHvaNeLsVl7-EZW1g',
		artist: '@sofia',
		event: 'Sticky Holidays'
	},
	{
		id: 49099943,
		slug: 'sticky-holidays-day-8',
		name: 'Sticky Holidays - Day 8',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-337d-781a-80bb-10ec5313fde7/J0R1aOHWYqVHKI9-iM_67un_wxc7xi8F0HYu3YoddAw',
		artist: '@msw',
		event: 'Sticky Holidays'
	},
	{
		id: 49099944,
		slug: 'skullpup-pixel',
		name: 'Skullpup Pixel',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-e79e-71d9-864d-91436256ab9e/rQu51iC6SL9UlragMGyKKI-Tggi44yBgWthqSvOInxc',
		artist: '@acon',
		event: 'Apocalypse'
	},
	{
		id: 49099945,
		slug: 'sticky-holidays-day-9',
		name: 'Sticky Holidays - Day 9',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-36b8-764e-b37d-cb6a37e0b750/NufTnIfq4k8YPUnfSUwidTf5wxRwbsezy3VegL3OHDk',
		artist: '@ItsKareem',
		event: 'Sticky Holidays'
	},
	{
		id: 49099946,
		slug: 'tamagotchi-sticker',
		name: 'Tamagotchi Sticker',
		cdnUrl: 'https://cdn.hackclub.com/019ea900-4bb7-786f-b0ea-f2d2ff80b504/Tamagotchi_Sticker.png',
		artist: '@candy'
	},
	{
		id: 49099947,
		slug: 'x-marks-the-spot',
		name: 'X-Marks the Spot',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-ab0c-7841-af70-b7992c8b1cd5/t4p4e7vGvWiKGUq9X8J0mnzO10I2gZHHjrIt3AuA2lU',
		artist: '@kestrel',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099948,
		slug: 'agate-guild-patch',
		name: 'Agate Guild Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-424d-7d13-b9cd-d09cbce099b4/hTN3OoG3T_fFPCPQJ95Q7sfrTetHn2MME0dfXHOhn-U',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49099949,
		slug: 'sprig-holographic',
		name: 'Sprig Holographic',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-f8b5-79de-bc6d-0fcc9be5992f/qvmt4-2Xf8C0XvUTWGj619mCHZ_ZImQlSwt751sVHPs',
		event: 'Sprig',
		shiny: true
	},
	{
		id: 49099950,
		slug: 'terra-rainy',
		name: 'Terra Rainy',
		cdnUrl: 'https://cdn.hackclub.com/01a231d4-0e4a-7ae5-bf2d-e14d6aaf8c18/terra_w1_rainy.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49099952,
		slug: 'roulette-star',
		name: 'Roulette Star',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-6a6e-729c-94ec-0d9c3d5b26f3/KPRibdkCpU3JL3JjSw0Ny2-VLRf092Txp6bwrA3cTvY',
		artist: '@tongyu',
		event: 'Roulette'
	},
	{
		id: 49099953,
		slug: 'ruby',
		name: 'Ruby',
		cdnUrl: 'https://cdn.hackclub.com/01a164b2-9359-7e4e-923f-4c93c2e6a06b/Ruby.png',
		artist: '@bunnyguy',
		event: 'Wrangler'
	},
	{
		id: 49099954,
		slug: 'hacky-new-year',
		name: 'Hacky New Year',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-0d49-707e-abd9-f39d493e3edc/GkD8Hw-S0-FJxNy5El8tLmrbX5Chr8HO0PO4T4Eakik',
		artist: '@msw'
	},
	{
		id: 49099955,
		slug: 'lopa-dm-me',
		name: "Lopa 'Dm me'",
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-1bea-7925-aa72-f703d0aed107/h3R2FNhBgYvg7Pdd_4N-3wRR1ae0a4LInmYaDjtLSqo',
		artist: 'U05MKEZUY67',
		event: 'Juice'
	},
	{
		id: 49099956,
		slug: 'low-skies-dragon-head',
		name: 'Low Skies Dragon (head)',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-60ce-7e9a-9447-d5d6b013e9cf/BvLSq2Kgz8YHjZJRoKVQJPIMLY-T7Gz3CacU3bDnArk',
		artist: '@acon',
		event: 'Low Skies'
	},
	{
		id: 49099957,
		slug: 'stranger-hacks',
		name: 'Stranger Hacks',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-3a78-7baf-94e9-6aecb07a7e0b/z8vZ1X5wjFD6-59ct8e3JsRn7S9zMTHvw5dlhGRiHSM',
		artist: '@msw'
	},
	{
		id: 49099958,
		slug: 'terra-fantasy-dragon',
		name: 'Terra Fantasy Dragon',
		cdnUrl: 'https://cdn.hackclub.com/01a231f8-a89c-7d4e-9345-2618eba3ea11/terra_w6_dragon.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49099959,
		slug: 'athena-award-orpheus',
		name: 'Athena Award Orpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b5-3525-7a4c-87e9-d723e73e5f84/99059972-bb58-4729-8ac8-65a582645b67.png',
		artist: '@neptvisme',
		event: 'Athena Award'
	},
	{
		id: 49099960,
		slug: 'friends',
		name: 'Friends',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-d4c5-7f9f-9f8c-14ebcfd07730/84yvluZOqf79rRIrM7ePBly-SvJRaXxHrCM0ROrXQeA',
		artist: '@msw'
	},
	{
		id: 49099961,
		slug: 'journpheus',
		name: 'Journpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-b1cc-77df-be46-02823f8e9aae/WgRVP8aBkT89ibG8Xg_7yzS2Y1ktMfFRC9Ga-j9RGfo',
		artist: '@yessa',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099962,
		slug: 'juice-badge',
		name: 'Juice Badge',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-2a4f-7059-95b3-935e473661d3/8Qk2On_pCHhIEe80L9neCyYV10qAWpFbJA8GWy8__BQ',
		artist: '@tongyu',
		event: 'Juice'
	},
	{
		id: 49099963,
		slug: 'convertible-road-trip-sticker',
		name: 'Convertible Road Trip Sticker',
		cdnUrl:
			'https://cdn.hackclub.com/019ea900-4854-772c-ae34-59ed8c393df8/Convertible_Road_Trip_Sticker.png',
		artist: '@kat'
	},
	{
		id: 49099964,
		slug: 'onekey',
		name: 'Onekey',
		cdnUrl: 'https://cdn.hackclub.com/01a164c1-c50e-793d-8091-6c86df53e8a4/07-06-2026-1556.png',
		artist: '@bunnyguy',
		event: 'Onekey'
	},
	{
		id: 49099965,
		slug: 'valorant',
		name: 'Valorant',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-5638-7e76-b452-403140278cf6/kGEtZqBIg84NmRwxT3mgS36czQ6kuOHhcRPhjHqxlk0',
		artist: '@msw'
	},
	{
		id: 49099966,
		slug: 'hornet-with-juice',
		name: 'Hornet with Juice',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-1416-79c1-9afd-c026d0699ea0/ZrGPw2u5Ih6Kd7DUiSx2KERooOF0J7S5JGvEGMGlonM',
		artist: '@Eel in Denial',
		event: 'Juice'
	},
	{
		id: 49099967,
		slug: 'riveter',
		name: 'Riveter',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-baa4-70e4-af4e-1064dc061011/hB4UbhPx7icEK3Z7fOY1jN418tjI9yWTnUQMfA9KWWk',
		artist: '@E-Lee-Za'
	},
	{
		id: 49099968,
		slug: 'mo-parts-mo-problems',
		name: 'Mo Parts Mo Problems',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-6fb1-751a-b3f9-54aa990c66df/6Wif_CyN9v5sKz5jTdOWYP916lhbpjdjbbi4EvztyEM',
		artist: '@msw',
		event: 'The Bin'
	},
	{
		id: 49099970,
		slug: 'sticky-holidays-day-14',
		name: 'Sticky Holidays - Day 14',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-1755-7a0c-9e6f-d9b08e0affd5/YDTGVqKSv30zwAf8kuudy8vr3dV_v2Q2gU4A01CZP7o',
		artist: '@bunnyguy',
		event: 'Sticky Holidays'
	},
	{
		id: 49099971,
		slug: 'trick-or-terra',
		name: 'Trick or Terra',
		cdnUrl: 'https://cdn.hackclub.com/01a1a202-1d15-7a8b-8520-2f56ec33d88e/halloween%20sticker.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49099972,
		slug: 'pathfinder-orpheus',
		name: 'Pathfinder Orpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-01e9-7390-b92d-6fe30da7dfe0/AJ1HKaKLtW0e9SkKRmYproW2RAseqoewfwH6yez7dvI',
		event: 'Pathfinder'
	},
	{
		id: 49099973,
		slug: 'juice-pcb',
		name: 'Juice PCB',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-e4cc-7a2e-a398-6095e7fd5e84/1bcRXJRZ6ikBifXwjF5pKxEiXfcRD2wTAuJYwQ5i1Po',
		artist: '@junaid & @tongyu',
		event: 'Juice'
	},
	{
		id: 49099974,
		slug: 'sticky-holidays-completion',
		name: 'Sticky Holidays - Completion',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-fc74-7413-aee1-fd72b332efe2/ssgrW9rrnOsweMU2Y8QN_EPFOaXskjLzycg4DYTTjfI',
		artist: '@kal',
		event: 'High Seas',
		shiny: true
	},
	{
		id: 49099975,
		slug: 'sinerider-pink',
		name: 'Sinerider Pink',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-d728-7c56-bf86-9f481c391cc4/D2WJLxmQJe-lwBKK0TGpxV3OF20iQb5xWIWGTNjzQfY',
		event: 'Sinerider'
	},
	{
		id: 49099976,
		slug: '2021-design-awards',
		name: '2021 Design Awards',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-5363-7740-bfbc-79ece7694218/PMXexAvte4vqXTir54dU7B1ziZnSF70OsIwJ5hsUvhw'
	},
	{
		id: 49099977,
		slug: 'skullpup',
		name: 'Skullpup',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-df73-73b7-9c58-fb0352b524c5/c_7ver5OmihrvJpX40JdVZN2ZKCS3DlJ1OTnEdTzaHA',
		artist: '@vivian',
		event: 'Apocalypse'
	},
	{
		id: 49099978,
		slug: 'single-neuron-activated',
		name: 'Single Neuron Activated',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-db9e-7654-bc0b-e422c3eda4a1/lQLhxQy-QQM-Emq_ytvXL6CY9hKZpKCe3qhbr5aaFtI',
		artist: '@msw',
		event: 'The Bin'
	},
	{
		id: 49099979,
		slug: 'spelunking',
		name: 'Spelunking',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-ae53-7d23-9bad-fe049fae1d6e/p6xqz0KcA7gi8GOoIgnypeeeq8icgE8wrsFxo__j2dw',
		artist: '@ToxicStarfall',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099980,
		slug: 'athena-black',
		name: 'Athena Black',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b6-1ce6-77b2-a081-43d238494b6b/5d2c6ad2-6079-490d-8a10-b1bf04885b17.png',
		artist: '@neptvisme',
		event: 'Athena Award'
	},
	{
		id: 49099981,
		slug: 'card-flight',
		name: 'Card Flight',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-58a4-7cf4-b737-cbf885a4c87c/74Zn7sck4dpc9s9lnOGIDTlnwI8EW-xGo8SIrvbX6Bk',
		artist: '@tongyu',
		event: 'Roulette'
	},
	{
		id: 49099982,
		slug: 'annabel',
		name: 'Annabel',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-739b-7ea4-84d9-5973c15317e8/eWuxZz3xLh8iKspAVSW-jgEtRTqP2m_1UbbhuuxZ_iI',
		artist: 'Rachel Albert'
	},
	{
		id: 49099983,
		slug: 'athena-award-bow',
		name: 'Athena Award Bow',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b3-f5f0-716e-93b5-411abc7613a4/Untitled%20design%20(13).png',
		artist: '@neptvisme',
		event: 'Athena Award'
	},
	{
		id: 49099984,
		slug: 'dummies-v2',
		name: 'Dummies V2',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-b747-71a6-b4cc-ff636c7d9401/VK-MIAsh1vNaQGGI_PA887Dxf5rFQ94WU44HGQsV8GQ',
		artist: '@Alicia Estrada',
		event: 'Dummies'
	},
	{
		id: 49099985,
		slug: 'apocalypse',
		name: 'Apocalypse',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-7210-7aa1-9229-aef624199470/B3ia27Q5Fyq8U9rYXZT7_lwsb2Lm0SiRJRGF1mRR2SI',
		artist: '@acon',
		event: 'Apocalypse'
	},
	{
		id: 49099986,
		slug: 'siege-week-5',
		name: 'Siege Week 5',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-6425-73d3-9710-67e200ccb6c3/v_gegKkAlFwr061JAawjLkN5M4F245HEZDOOFsIOq3I',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49099987,
		slug: 'costume-swap',
		name: 'Costume Swap',
		cdnUrl: 'https://cdn.hackclub.com/01a22f5b-c080-7fc3-9e37-2db4b29e5e6a/costume_swap_out.png',
		artist: '@Cinders'
	},
	{
		id: 49099988,
		slug: 'sticky-holidays-day-13',
		name: 'Sticky Holidays - Day 13',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-12d0-737e-b2fa-33551252e87c/qCwXcq2mx9Hu0a4rUzbR9Pj0O3e1mitDWCVJ4ya2By4',
		artist: '@acon',
		event: 'Sticky Holidays',
		shiny: true
	},
	{
		id: 49099989,
		slug: 'blueprint-racoon',
		name: 'Blueprint Racoon',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-cf85-7157-8f31-60d2d85511f4/xwyFHDREaYmy8UPVmjQsNx22436W7mbLsP9DunDDI9I',
		artist: '@idksarah',
		event: 'Blueprint'
	},
	{
		id: 49099990,
		slug: 'svelte-coin',
		name: 'Svelte Coin',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-0d4f-7fea-9db6-dfbcf48801df/JUR2oTOwoMSnpzydBquFH8wJRppoJEl-fPcX5B9jzXA',
		event: 'Smelte'
	},
	{
		id: 49099991,
		slug: 'dummies-v1',
		name: 'Dummies v1',
		cdnUrl: 'https://cdn.hackclub.com/01a22f5b-c61b-7cdb-a086-c7ca350f2447/dummies_v1_out.png',
		artist: '@peleg2210',
		event: 'Dummies'
	},
	{
		id: 49099992,
		slug: '2020-progress',
		name: '2020 Progress',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-4bc2-7f06-aeb2-1c7eb4b3c647/Bk4zIeurNnhNhjQR-xYRsMq3oTYJobCQsfMJJB2WEQ4'
	},
	{
		id: 49099993,
		slug: 'trust-no-one',
		name: 'Trust No One',
		cdnUrl: 'https://cdn.hackclub.com/01a164c2-519a-7a2e-9669-83b98f04b924/08-27-2026-1516-1.png',
		artist: '@bunnyguy',
		event: 'jame gam'
	},
	{
		id: 49099994,
		slug: 'tired',
		name: 'Tired',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-c842-71a5-a3a1-3a4182a47dd5/Sxrp4UXTIM9pNgAwfwHug1SkPRhJGtnE3CbneVUTbYM',
		artist: '@ToxicStarfall',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49099995,
		slug: 'all-fun-javascript',
		name: 'All Fun Javascript',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-6a81-746c-b120-530c28af90af/vK6EZcwLwchDn5fioIAThNkuvyeCl91pkkj4rmUK76U',
		artist: '@cwalker'
	},
	{
		id: 49099996,
		slug: 'sticky-holidays-day-1',
		name: 'Sticky Holidays - Day 1',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-00b6-7610-b4d3-30886627c2df/FKKPFUrNHWBAFmxzUV9vjCWSeKtn1iimAR3vAZnKQ6U',
		artist: '@magic frog',
		event: 'Sticky Holidays'
	},
	{
		id: 49099997,
		slug: 'orpheus-ghost',
		name: 'Orpheus Ghost',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-921c-708a-adbb-a1aeab3bc33f/sb1frzbFi9rFqqrkhYSmtj6GF9I_8OVPVFQGCpinNzs',
		artist: '@msw',
		event: 'Spooky Boba'
	},
	{
		id: 49099998,
		slug: 'onboard-hatching-orpheus',
		name: 'OnBoard Hatching Orpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-837e-7a09-96f2-e5583f39775e/UzLFbMKFwmgWNHwx_axqhfGYigP7hOX8fSypV7E7LdE',
		event: 'Onboard'
	},
	{
		id: 49099999,
		slug: 'high-seas',
		name: 'High Seas',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-2b3f-7b46-a6a3-3a71fcf84180/Jkf8ecjIlvrHrqvvL9H_kp3PvD5gYFHFvT-1rbzdVJI',
		artist: '@acon/@msw',
		event: 'High Seas'
	},
	{
		id: 49100000,
		slug: 'hcb-mobile',
		name: 'HCB Mobile',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-9735-7162-a0d5-ef83bff91dc5/2RGEUZRySO5Og8NlJd0W3x0lIKIK8SUT14Wlujrb794',
		artist: '@yessa',
		event: 'HCB'
	},
	{
		id: 49100001,
		slug: 'designed-for-rewind',
		name: 'Designed for Rewind',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-9b01-7ba3-b52b-2ff3481f0010/AFwy6RFoD8v4NJ2X0a8dEhdI7jLvQXFgo_lwcSkzk2M',
		artist: '@froppii',
		event: 'Rewind'
	},
	{
		id: 49100002,
		slug: 'balloon-brigade',
		name: 'Balloon Brigade',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-f9e6-7376-a0de-a3f9ee21e83a/4A8Rh8gdz4xWOKE0T2DkgL6pb9KtLCHSZ-oEZCKAYIE',
		artist: '@froppii',
		event: '2025 Summer of Making'
	},
	{
		id: 49100003,
		slug: 'drip',
		name: 'Drip',
		cdnUrl: 'https://cdn.hackclub.com/01a164b2-af71-70e0-b77a-ccebbae7469b/Drip.png',
		artist: '@bunnyguy',
		event: 'Wrangler'
	},
	{
		id: 49100004,
		slug: 'cac',
		name: 'CAC',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-a7a3-724e-a1ea-25933cbaf9ab/oOqsPk4ZxMvh2n6ba7r4_ULwOYJz8-J7I761xKi6oqk',
		artist: '@bunnyguy',
		event: 'Congressional App Challenge'
	},
	{
		id: 49100005,
		slug: 'orphmoji-melting',
		name: 'Orphmoji melting',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-a55e-7f0f-b67f-18684ad6c4d3/zGbCIuBBdvq17MYY5vU-NPj9Cwx7-EPQ_fWifN47AZc',
		artist: '@acon'
	},
	{
		id: 49100006,
		slug: 'cdpheus',
		name: 'CDpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-a1ef-72c1-bcbb-f111f914aa1f/lvcxOBKNqcV8CBLK5gHCyCjnnEXN0V8BXMoyWfH4Zio',
		artist: '@froppii',
		event: 'Rewind'
	},
	{
		id: 49100007,
		slug: 'siege-week-7-orph',
		name: 'Siege Week 7 (Orph)',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-7047-7d2a-81ba-ae714d80c5fc/Gn0y4jkXUP-hOQ8qeT-1LxSkQJ-ELICzm-1QD-79Jq0',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49100008,
		slug: 'terra-peach-blossoms',
		name: 'Terra Peach Blossoms',
		cdnUrl: 'https://cdn.hackclub.com/01a231f8-94b6-7600-81ad-863503aa2f43/terra_w5_peach.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49100009,
		slug: 'svelte-melt',
		name: 'Svelte Melt',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-059b-7211-877f-a63fd1bf0607/7-FVa--WM-nTipI8d1nW3kI3uRLr5loHD-ieRobYDSM',
		event: 'Smelte'
	},
	{
		id: 49100010,
		slug: 'duck-on-boat',
		name: 'Duck on Boat',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-b6a5-743a-a1a1-dbc911c35ad8/e3WTx3wCEfblkWSN9vELz-iw_I3NWviqtf4_2seNmbU',
		artist: '@renran sun',
		event: 'Shipwrecked'
	},
	{
		id: 49100011,
		slug: 'heidi-ships-u-her-repo',
		name: 'heidi ships u her repo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-2746-76af-8810-2ac8922e247e/SML9obcMIIy3cTYDGWwmoGNXHR5QzzlikYK7EPIP_1g',
		artist: '@msw'
	},
	{
		id: 49100012,
		slug: 'minecraft',
		name: 'Minecraft',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-6c56-7208-9652-85361bda182a/6Q8J6d86pepeQgMAplQfNQgOW2R7JtDbIatEcvccn4A',
		artist: '@msw'
	},
	{
		id: 49100013,
		slug: 'terra-poobert-mail',
		name: 'Terra Poobert Mail',
		cdnUrl: 'https://cdn.hackclub.com/01a231e5-c0ec-7a83-88bc-0e0eceead443/terra_w2_poobert.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49100014,
		slug: 'horse',
		name: 'Horse',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-3a7c-7060-a285-51f355d4600e/idPCJD4iASDN7H7qJkC6ph4vIZiUWeBvtdq8qz5EYhY',
		event: 'Stable Quarters'
	},
	{
		id: 49100015,
		slug: 'low-skies-dragon-body',
		name: 'Low Skies Dragon (body)',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-5c93-77ab-a991-81dea6b3b176/T-xv-lfVKlAtFm0bTFGwdrCAsNBTvXpXrUloargvX0c',
		artist: '@acon',
		event: 'Low Skies'
	},
	{
		id: 49100016,
		slug: 'scared-heidi-49100016',
		name: 'Scared Heidi',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-1c49-7a5e-9b23-c57faa3ac89b/D8XVA5Xudf2Klo2gBXV-ZSmhp2WFkPtg9hoHej-GnzI',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100017,
		slug: 'wrangler-hibiscus',
		name: 'Wrangler Hibiscus',
		cdnUrl: 'https://cdn.hackclub.com/01a22f64-230e-7381-bda5-d9c3b05e173d/wrangler3.png',
		artist: 'bunnyguy',
		event: 'Wrangler'
	},
	{
		id: 49100018,
		slug: 'sulfur-guild-patch',
		name: 'Sulfur Guild Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-3ea9-7eea-9fbd-326772f33949/saNc1NzFpQ8aIgRCouD0TQ-VjRwPXAIMZs_x6JQ94vw',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49100019,
		slug: 'cerberus',
		name: 'Cerberus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-24ad-7e36-9b30-08afb0e1bd21/4o1lnf5wTj9xRKfS5r1r-uUeWN3jtI6dhSefSruYMU0',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100021,
		slug: 'pride',
		name: 'Pride',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-b161-71d4-bbe3-3bcda425d05f/V317I7uK8teFAFpHora77uEw2HUXDa9nZSuCHkUs5ok'
	},
	{
		id: 49100022,
		slug: 'arcade',
		name: 'Arcade',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-7779-7e4c-be15-0d854aa8d58e/htDXrFg5iJ0FhoKPD_N2ycUzXg0UQGqxrk_kCJhNi-4',
		artist: '@msw',
		event: 'Arcade'
	},
	{
		id: 49100023,
		slug: '2016-hack-camp',
		name: '2016 Hack Camp',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-4490-7719-8bb5-4d420b5576c3/rICuKMtP3V2PIAGiAnP0xuypKD5BbEnJ2pF9T1REMx4',
		artist: '@JessicaKwok'
	},
	{
		id: 49100024,
		slug: 'orpheus-flag',
		name: 'Orpheus Flag',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-8eb6-7050-9ba5-cd9ed9949958/Ud0ZsmQ08LUg6Zdz1UiAoqUSrP9VXz19VGWb4ZL-nJs'
	},
	{
		id: 49100025,
		slug: 'deno',
		name: 'Deno',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-7bea-7917-bd3b-31bc12124287/_2vlofG_MXKI1LNbiN_V_Q84ku_7ol0BMRYdLykZDtA'
	},
	{
		id: 49100026,
		slug: 'captcha',
		name: 'Captcha',
		cdnUrl: 'https://cdn.hackclub.com/019e1f73-f11e-7656-b323-2daaf69a1e4c/02-27-2026-2241.png',
		artist: '@bunnyguy'
	},
	{
		id: 49100027,
		slug: 'hcb',
		name: 'Hcb',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-10f6-7b7e-a33e-c60905433d77/L3VxuGGDqgSSYfZxgxLt6aCznod6YaW7bJzjo8n380c',
		event: 'HCB'
	},
	{
		id: 49100028,
		slug: 'hq',
		name: 'HQ',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-9511-7529-ad38-48644390ed7a/OiM_3TARpvpCpARQtRe7ga4xCZxhltqDyRmk9rOxXWI',
		artist: 'Rachel Albert'
	},
	{
		id: 49100029,
		slug: 'yuri',
		name: 'Yuri',
		cdnUrl: 'https://cdn.hackclub.com/01a164b2-71a7-7d57-92f3-34f9e0301a98/Yuri.png',
		artist: '@bunnyguy',
		event: 'Wrangler'
	},
	{
		id: 49100030,
		slug: 'coffee',
		name: 'Coffee',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-8b60-7644-b25f-36cbf8789e53/8ULA603pI2SaHSYaPZ2810WbtvFCRm9AJbio2gUyY50',
		artist: 'Rachel Albert'
	},
	{
		id: 49100031,
		slug: '2018-holidays',
		name: '2018 Holidays',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-4850-7034-b708-81f16dbe445b/_1BhNclxWs_uz3ex5YllITl2vKM78ein7jSsv-vJpcc',
		artist: '@JessicaKwok'
	},
	{
		id: 49100078,
		slug: 'orpheus-and-heidi-snuggle',
		name: 'Orpheus and Heidi Snuggle',
		cdnUrl: 'https://cdn.hackclub.com/01a22f5f-5b41-7d6c-b657-0c8cd7bb0dce/osnug_out.png',
		artist: '@Cinders'
	},
	{
		id: 49100033,
		slug: 'hacking-on-sleeping-mat',
		name: 'Hacking on Sleeping Mat',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-8713-7714-920c-b0b203f43d3d/pdMzOlrpF-RWKJIt8LlCepYfE4TS981-rj9y6UcF5hk',
		artist: 'Rachel Albert',
		event: 'Parthenon'
	},
	{
		id: 49100034,
		slug: 'tiktok',
		name: 'Tiktok',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-4aec-7ac2-a139-49447c28508f/D3ilKDiBWnOri6ta1ETdO4lxMSXupRYEQSPzSW_jAmg',
		artist: '@msw'
	},
	{
		id: 49100035,
		slug: 'sticky-holidays-day-12',
		name: 'Sticky Holidays - Day 12',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-0e1c-728a-b55d-8fdb21e7d730/LXCZqC5mauUlCDq9oHXcEQQI6aD1mfX08xydKhulQYg',
		artist: '@kal',
		event: 'Sticky Holidays'
	},
	{
		id: 49100036,
		slug: 'orpheus-and-heidi-laptops',
		name: 'Orpheus and Heidi Laptops',
		cdnUrl: 'https://cdn.hackclub.com/01a22f5f-61c3-7059-a80f-5ac2096a71b8/olap_out.png',
		artist: '@Cinders'
	},
	{
		id: 49100037,
		slug: 'm-a-s-h',
		name: 'M A S H',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-6534-7cfa-88e0-456dd4d58925/czf13_NtWOvo_scXSdiK4bYOR4KBzV3U1GYhVMdGaF8',
		artist: '@msw'
	},
	{
		id: 49100038,
		slug: 'orpheus-with-juice',
		name: 'Orpheus with Juice',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-184b-7970-a981-a17ec1acfffb/w-FUUS_4W22CLH3jmcfKg-jvLz0W9aFRWU9Fzjsu3DY',
		artist: '@tongyu',
		event: 'Juice'
	},
	{
		id: 49100039,
		slug: 'siege-week-11',
		name: 'Siege Week 11',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-85d4-7aa0-9944-e04ca8cffd21/NV0W7EosDMym-suvipgHt9VC0VJmhB05sQyxNo7LUt8',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49100041,
		slug: 'heidi-pleading',
		name: 'Heidi Pleading',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-237a-7aed-89c3-e60a9f562ae6/47QlTJFkr25F8SM6jxi0ek0aWavxHqHZYRA26PLvgag',
		artist: '@msw'
	},
	{
		id: 49100042,
		slug: 'soldering',
		name: 'Soldering',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-aa55-7adb-a636-8d477513aab1/JZlU349iOT50at4Fxq_JXSw2XArepa7a4VX1y7oEqUU',
		artist: 'Rachel Albert'
	},
	{
		id: 49100043,
		slug: 'arrpheus',
		name: 'Arrpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-7b43-7947-95bc-69448473648e/EqVe4I729lSVbZmAPySudZrHDpXwnfaYywxjMuCv0Uk',
		artist: '@bunnyguy',
		event: 'High Seas'
	},
	{
		id: 49100044,
		slug: 'orpheus-being-clawed',
		name: 'Orpheus Being Clawed',
		cdnUrl:
			'https://cdn.hackclub.com/019e17bb-45bd-7bce-a3ab-6a980a4eb4da/Untitled%20design%20(14).png',
		artist: '@msw',
		event: 'Arcade'
	},
	{
		id: 49100045,
		slug: 'blot-robot',
		name: 'Blot Robot',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b8-5abc-7ccb-958c-a2eeeaad9537/cd25c4cc-1364-467c-ae02-8d6375e13ca7.png',
		event: 'Blot'
	},
	{
		id: 49100046,
		slug: 'instant-film',
		name: 'Instant Film',
		cdnUrl: 'https://cdn.hackclub.com/019e14f7-2b88-7a93-9298-af1ad54a36f2/sticker%201.png',
		artist: '@froppii'
	},
	{
		id: 49100047,
		slug: 'juice-logo',
		name: 'Juice Logo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-3d35-74b9-b448-3fa7a6055415/ZQ7g76-3Ylp5eXvHnSHaaMwvVzoss-A2VjGQDOBBDmg',
		artist: '@magic frog',
		event: 'Juice',
		shiny: true
	},
	{
		id: 49100048,
		slug: 'wrangler-sunflowers',
		name: 'Wrangler Sunflowers',
		cdnUrl: 'https://cdn.hackclub.com/01a22f64-1e81-7598-b6b5-6b2ac926df72/wrangler2.png',
		artist: 'bunnyguy',
		event: 'Wrangler'
	},
	{
		id: 49100050,
		slug: 'terra-banana-split',
		name: 'Terra Banana Split',
		cdnUrl: 'https://cdn.hackclub.com/01a231f8-857b-7c30-a57b-fb5bf2839b72/terra_w4_banana.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49100051,
		slug: 'undercity-logo',
		name: 'Undercity Logo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-4c51-7430-b0fa-f4dfde4cde32/w04WAzhrW6C7yoheNv9CdZ20XWogrb2aE5KfumnpCRY',
		event: 'Undercity'
	},
	{
		id: 49100052,
		slug: 'fragile',
		name: 'Fragile',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-4929-78a0-9990-f366fd43b265/KAmFmcWdoXrKNB_Mw7fPmKA-Sa3RI9qglXVjC0oYBB8',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100053,
		slug: 'sinerider-blue',
		name: 'Sinerider Blue',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-d333-7901-91f4-2237bb906839/wqRZRgNcgVCd6oROnq6qs-tcrHMDyiQjntV_Em0wydw',
		event: 'Sinerider'
	},
	{
		id: 49100054,
		slug: 'heidi-croft',
		name: 'Heidi Croft',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-c1f9-76c8-a841-e70bf5f30bcc/aAEXj6Odrp1eNhAu7OtuLvNi-OVuHe15rof8KzfRl5I',
		artist: '@bunnyguy',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100057,
		slug: 'lou-hacking',
		name: 'Lou Hacking',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-901f-7f91-92fd-426463042f75/quemkGmINrZ4f3rHv2uMiu1oSXijFzY8ja0SeWSgg6c',
		artist: 'Rachel Albert'
	},
	{
		id: 49100058,
		slug: 'orpheus-nonchalant-chair',
		name: 'Orpheus Nonchalant Chair',
		cdnUrl: 'https://cdn.hackclub.com/01a16468-34d8-7c75-b636-eb4cdd1d9370/Nonchalant-Chair.png',
		artist: '@jovieee',
		event: 'Hack Club: The Game'
	},
	{
		id: 49100059,
		slug: 'rainy',
		name: 'Rainy',
		cdnUrl:
			'https://cdn.hackclub.com/01a1647d-19c3-7ef6-863a-628b5c88554d/rainy%20sticker%20v2%20b.png',
		artist: '@kl',
		event: 'Terra'
	},
	{
		id: 49100060,
		slug: 'valorant-vertical',
		name: 'Valorant Vertical',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-5a0d-7733-af0c-9422424a874a/08OLfpt09fswvOqiDGpvseWkc4q9nm-izMseTVoT7cU',
		artist: '@msw'
	},
	{
		id: 49100061,
		slug: 'epoch',
		name: 'Epoch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-bf93-7d42-a7fa-6923ad9b12bc/EWvw1i8Cxgd93i-_Bkj-2zCKiMNdf3QJK6y_7FnVu64',
		event: 'Epoch',
		shiny: true
	},
	{
		id: 49100062,
		slug: 'coding-with-balloon',
		name: 'Coding with Balloon',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-7816-7d3d-ab65-c8a08abea7b5/udRgNOCLxxvEF1musQFIUhSUPdnO9U5xON6LbS3R2Wc',
		artist: 'Rachel Albert'
	},
	{
		id: 49100063,
		slug: 'white-rabbit-candy',
		name: 'White Rabbit Candy',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-2dac-700f-a52e-add0618efacc/-KOJKflgHwNgeuARRLS_o1YRPZG9YzeJSLvwtcNm5A8',
		artist: '@idksarah',
		event: 'Juice'
	},
	{
		id: 49100064,
		slug: 'siege-week-6',
		name: 'Siege Week 6',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-6913-786b-b131-bd7dd7f725a6/2AnYaZGsALfeZQXFD0sPMiKWfVZGT80FBy3-DPVuMkM',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49100065,
		slug: 'coconopheus',
		name: 'Coconopheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-c4f1-749d-bde6-d3a267cfd9e9/l6qEZptkPsfCkS7GDVFyCVnRCsz3xqV2l2ZqiUKOcN0',
		artist: '@ren',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100067,
		slug: 'siege-week-13',
		name: 'Siege Week 13',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-9105-7d3c-9f1b-dedfc59ba832/piA6U6DtIGeLsU5N1KegNglywJEU_v-FYS2CzmKIwRA',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49100069,
		slug: 'nasa',
		name: 'Nasa',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-766a-7cb4-ac34-ec2cdeab9260/e7ibKbv-Wg8ABpJMfnpbIxQcEjWrZATLIyxlq5_tbAI',
		artist: '@msw'
	},
	{
		id: 49100070,
		slug: 'godot-juice',
		name: 'Godot Juice',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-0119-743b-824e-34becd600572/Q5ibs6pWFoU-zvTk8IbI-GmiXlQiKvAdFS7iKxAFYvA',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49100071,
		slug: 'game-lab',
		name: 'Game Lab',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-dc56-7811-8af3-62033bdb0ac3/hG_tLD5koVpmSpYXtxtjFsKqTLdyoBFo-s980GZGYpc',
		event: 'Game Lab'
	},
	{
		id: 49100072,
		slug: 'fleaing-slack',
		name: 'Fleaing Slack',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-d33f-7e0d-bb37-c4d590e93242/ahwlIraLK86skG3XzFeTquvjbHAdRbIxjCX5yX3Fiy4',
		artist: '@kl',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100073,
		slug: 'three-heads',
		name: 'Three Heads',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-340d-75e3-8a79-8faf3bbd00d3/paJjs8ZFI09ICz9t2ASxs4QHv7c7zIIPY3vFDyNVbfw',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49100074,
		slug: 'nest-hat-orpheus',
		name: 'Nest Hat Orpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-7b7a-74db-8fc9-691517f1ecb6/lowjuw44RnmlVZxNX_JFs5asY3BzQ_SqORZhbXRNpEg',
		event: 'Nest'
	},
	{
		id: 49100075,
		slug: 'hcb-inclusion',
		name: 'HCB inclusion',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-ae16-767e-b0dd-f94c724d671b/8kP72-jrznWfwxguRyUjYt5KQbc3mNrdlQNu6Zv1e1Y',
		event: 'HCB'
	},
	{
		id: 49100076,
		slug: 'juice-envelope',
		name: 'Juice Envelope',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-0fdf-745d-92ce-ca7928e4be70/a1V1j_gWmFfCOv-O6W6KdAMyYf_uxxTWubhvqX9cfmA',
		artist: '@kl',
		event: 'Juice'
	},
	{
		id: 49100077,
		slug: 'gold-framed-city',
		name: 'Gold Framed City',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-8144-7b76-8e0a-db90c908121f/NnYsCqpXH8ZAUYKRzLDvXuizO90RlysWRVmx2LsFUug',
		artist: 'Rachel Albert',
		event: 'Parthenon'
	},
	{
		id: 49100079,
		slug: 'hollow-orpheus',
		name: 'Hollow Orpheus',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-cf9c-7b08-a1de-9969822c6dba/S-YwnmFifTeAIDArfDN_AfItUGaiIgwHGRd77SUWtxA',
		artist: '@Abhay',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100080,
		slug: 'hcb-pumpkin',
		name: 'Hcb Pumpkin',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-17dd-7d7b-b101-7a898396d8ea/xqojZrw3BSWPt0D9Zi-6A65AL7_MJUPdbHkfUesuRYQ',
		event: 'HCB'
	},
	{
		id: 49100081,
		slug: 'pixel-lemon',
		name: 'Pixel Lemon',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-22e1-716f-96a4-a1ea0b7758af/Cgv7og0iCqoN0KnA3Q2rYfW2hFtSCNZHMjiLL9XdCjU',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49100082,
		slug: 'sledding',
		name: 'Sledding',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-eb70-7cdc-ac44-2de8331c92ac/0PaTJqJYznay-GFfrSVQsLvlSptbvZbQYB48AXiOS58',
		artist: '@ella'
	},
	{
		id: 49100083,
		slug: 'find-out',
		name: 'Find Out',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-ce0e-72d1-ae20-c8542d18492b/CQ255gHwcOlvBinBkahvaAiBjQq8-OG9mjgfvMUZkp8',
		artist: '@msw'
	},
	{
		id: 49100084,
		slug: '3am-sleepy-orpheus',
		name: '3am Sleepy Orpheus',
		cdnUrl: 'https://cdn.hackclub.com/01a230e2-fb80-7981-8d8a-0feea5577e25/3am_a.png',
		artist: '@Artby',
		event: '3am'
	},
	{
		id: 49100085,
		slug: 'construct-heidi',
		name: 'Construct Heidi',
		cdnUrl: 'https://cdn.hackclub.com/01a2318a-97cf-7390-85bd-4a535e6a8b56/construct1.png',
		artist: '@KittyCat',
		event: 'Construct'
	},
	{
		id: 49100086,
		slug: 'first-co-branded-no-ears',
		name: 'FIRST Co-Branded No Ears',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-d18f-7fe1-9295-ee266468fcae/CmUHl2peCILSkt_-8DukbOjqJdXvshiNPv16dtGnSOA',
		artist: '@msw',
		event: 'Hack Club x FIRST'
	},
	{
		id: 49100087,
		slug: 'black-lives-matter',
		name: 'Black Lives Matter',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-912a-740f-8b8b-daf50bdf76b3/3GWYawl7WzY5O2ZkGPs28mNHFeHLapcFxWB4NC2qFc0'
	},
	{
		id: 49100088,
		slug: 'scrapyard-logo',
		name: 'Scrapyard Logo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-c69e-7b88-ac60-078546776d20/4xJVLjihCsyIRhnvbZ9hGTWLHFyGJh-m2AiQ4H7Llsc',
		event: 'Scrapyard'
	},
	{
		id: 49100089,
		slug: 'high-seas-github',
		name: 'High Seas GitHub',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-2f01-7c5b-8b2d-06f57f65892f/RMj7oNLyvngdZh9ZdjNegfxYTtSJBBD9kjVjDoqOQGA',
		artist: '@acon/@msw',
		event: 'High Seas'
	},
	{
		id: 49100090,
		slug: 'grab',
		name: 'Grab',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-e3aa-74d7-9bc3-e2699195ad2a/WT7qHNSIeKcZrJJXdoumXD9r_fyRnG8d0D169XL-xzI'
	},
	{
		id: 49100091,
		slug: 'wildflower-organic',
		name: 'Wildflower Organic',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-6e85-78f0-98db-b9d8897e917f/-7RJeInxRvNl8uCrhlyVGO98REVIizvJDEvjGdGP9Wk',
		artist: 'Rachel Albert',
		event: '2025 Summer of Making'
	},
	{
		id: 49100092,
		slug: 'sprig',
		name: 'Sprig',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-f51d-7943-8c83-3a7cdf0e67f0/1KmgaN38MlgZJfUdU9CN2cmMCE7rD6wc0jAqqt-WvKA',
		event: 'Sprig'
	},
	{
		id: 49100093,
		slug: 'raycast',
		name: 'Raycast',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-b54c-789b-8a50-4c5acbbfcde1/xkh4AEDWn_yr8pZQKM7yWwftAuXfj2io3p_WZZQogt8',
		shiny: true
	},
	{
		id: 49100094,
		slug: 'phantom-seal',
		name: 'Phantom Seal',
		cdnUrl:
			'https://cdn.hackclub.com/01a164be-8510-76d4-8814-6482c7f26a4b/Untitled383_20260930155636.png',
		artist: '@kat',
		event: 'Phantom'
	},
	{
		id: 49100095,
		slug: 'orphmoji-yippee',
		name: 'Orphmoji Yippee',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-ad49-752d-b352-3d2476050a80/k9mMHxhtueYKK9F1p7WcTNrplskR78joIsvFkLAWNHw',
		artist: '@acon'
	},
	{
		id: 49100096,
		slug: 'cascade',
		name: 'Cascade',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-ab59-7018-99f2-dbe3e2a181f0/h3ySYOc7tcNOQuzTqhjJdYthPaDUV_UyHv1yPc-Kq9E',
		artist: '@Astro',
		event: 'Cascade'
	},
	{
		id: 49100097,
		slug: 'juice-persimmon',
		name: 'Juice Persimmon',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-eb19-7b77-8484-7c90d653d996/sXDMWAvnU09SouurWiSkbzvdnDxsAvlZqTbyL326guk',
		artist: '@kl',
		event: 'Juice'
	},
	{
		id: 49100098,
		slug: 'siege-week-7-heidi',
		name: 'Siege Week 7 (Heidi)',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-6cd2-7af9-b4f5-c356a26aa691/qB9SBrbVpDnMg2zT58BGx39LnodVQgTjsyiH6WQOntk',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49100100,
		slug: 'from-myth-to-mainframe',
		name: 'From Myth to Mainframe',
		cdnUrl:
			'https://cdn.hackclub.com/019e17b9-3ee7-780e-96f4-381616e452cf/f3e071c5-2942-456e-848b-2a06491b2b88.png',
		event: 'Athena'
	},
	{
		id: 49100101,
		slug: 'hacklantis-park',
		name: 'Hacklantis Park',
		cdnUrl: 'https://cdn.hackclub.com/01a22f5f-5435-7913-8876-4c1b67326a00/hpark_out.png',
		artist: '@Aanya',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100102,
		slug: 'tootsie-roll',
		name: 'Tootsie Roll',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-4da2-77be-9591-594ae2a46d9b/aE_M1h47fHJPbJThAUFjMj_xnZQCl0wysfKAPtjpydo'
	},
	{
		id: 49100103,
		slug: 'snek-stickersheet',
		name: 'Snek Stickersheet',
		cdnUrl:
			'https://cdn.hackclub.com/01a16479-cbac-7ca2-81f5-666d95059666/jukebox-sticker-sheet-4x6%20(1).png',
		artist: '@ren',
		event: 'Snek'
	},
	{
		id: 49100104,
		slug: 'sticky-holidays-day-5',
		name: 'Sticky Holidays - Day 5',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-2910-7d93-b79e-2ef37c4edca6/VSSoi1-DTUahyhnlHJGRDAtcOY0WSPbrFNbGDpzPzSg',
		artist: '@froppii',
		event: 'Sticky Holidays'
	},
	{
		id: 49100106,
		slug: 'juice-text',
		name: 'Juice Text',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-0c15-7ea7-b82b-5357a1b7fdea/hElHODhCrXbBMc_1A6gYrevOvLFT-fgUBYzSxN4rzzk',
		artist: '@Cinders',
		event: 'Juice'
	},
	{
		id: 49100107,
		slug: 'unity-juice',
		name: 'Unity Juice',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-0471-7570-a179-7898628946ad/Y0rluTEwjyO6OErXGd4DtH1JjsSYqJUDuOf8JF7pe1Y',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49100108,
		slug: 'ruby-49100108',
		name: 'Ruby',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-a2e0-726a-853c-f3a52d7e1fa2/Z1jM8iUzD8Uz4lD94S07Ej0hGiZFUa9V68Xt64Errn8'
	},
	{
		id: 49100109,
		slug: 'pixel-apple',
		name: 'Pixel Apple',
		cdnUrl: 'https://cdn.hackclub.com/01a22f56-5141-716f-9935-fbd13b2e5a6a/pixelapple_up.png',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49100110,
		slug: 'sulfur-head-patch',
		name: 'Sulfur Head Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-27f7-7d1d-9b98-5a92759fcd2e/X8EPYF7HU7zmHJOdRPYur-of-4cUQFw6gnttozdq25M',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49100111,
		slug: 'entropy-stickersheet',
		name: 'Entropy Stickersheet',
		cdnUrl: 'https://cdn.hackclub.com/01a164c1-4401-76bc-8d1e-63b2c4cb815a/07-02-2026-1223.png',
		artist: '@bunnyguy',
		event: 'Entropy'
	},
	{
		id: 49100112,
		slug: 'blueprint-x-amd',
		name: 'Blueprint x AMD',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-c7b2-7d7b-80a7-2e5029c9c012/wPmN578SZgsx7KCrl0HQ-LdpkI4IzNCkZpGJrTS_27k',
		artist: '@idksarah',
		event: 'Blueprint'
	},
	{
		id: 49100113,
		slug: 'in-n-out',
		name: 'In N Out',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-416b-7db9-80e9-619fff26a785/SvgDdm6EhpkNeJald1vGxv291LwIpY0A6jHabcUJDx4'
	},
	{
		id: 49100114,
		slug: 'rummage',
		name: 'Rummage',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-bfa7-78a8-8419-11663160dd2f/OmALnvv_ImAJg6zDjn-GsnHAUAgLJU8qD1SIZT5QjV4',
		artist: '@msw',
		event: 'The Bin'
	},
	{
		id: 49100115,
		slug: 'you-got-mail',
		name: 'You Got Mail',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-5d3c-7aa7-8b2c-bc6a123cba01/0gH7FoPip8sxo_GVALeVgz4DR2qHd0s1HHVEn8NlO0o',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100116,
		slug: 'hack-ok-please',
		name: 'Hack Ok Please',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-f2f4-7adf-903d-2ae53118748e/16YdmSzkmiz4lc8pBx9jtkmDBIRdjPQCI2w2SJTzhGw',
		artist: '@thevectorizedonut',
		event: 'Epoch'
	},
	{
		id: 49100117,
		slug: 'anxious',
		name: 'Anxious',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-b4a4-7c77-80a6-ab4995f8813e/QgVBcCZOPZP_ZeWoD2-AhBIIG71jUiyn_rwnCbEA2vA',
		artist: '@msw',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100118,
		slug: 'horizon-computer',
		name: 'Horizon Computer',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-3335-7cc4-848a-0b161ab9da6b/h8P9yxASfbVewkaAaWYzwL8F9AtqdOt1HlXdrwv3SkE',
		event: 'Horizon'
	},
	{
		id: 49100119,
		slug: 'heidi-in-a-car',
		name: 'Heidi in a Car',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-2059-78d3-a77f-3855808623e3/QovhR1as5uXe30_qbQkMXw7EKfVU7_Zb9VShq0x_NAA',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100120,
		slug: 'roll-the-dice',
		name: 'Roll the Dice',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-661c-7322-bff4-4cf477b9fa6d/lGLlYxug8G6N_spKl3tPFGKFCy6tadnXqZLSxg4-x60',
		artist: '@tongyu',
		event: 'Roulette'
	},
	{
		id: 49100121,
		slug: 'highway-badge',
		name: 'Highway Badge',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-3794-79a9-a7ae-b98defe2c44f/4z6xNQuWE9Su-uDsUxn3B2Y_LvAMyMcNRf5y9_NZyfg',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100122,
		slug: 'shrink-stickersheet',
		name: 'Shrink Stickersheet',
		cdnUrl: 'https://cdn.hackclub.com/01a164c7-a09f-793b-807e-d3050a974f02/image%20(50).png',
		artist: '@candy',
		event: 'Shrink'
	},
	{
		id: 49100123,
		slug: 'cursor',
		name: 'Cursor',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-9e6d-779f-b74c-93dcac7eabe1/BYRSVjEJs46D8WIgfRac6zQTtsG6eX-UW0J24Pb7Bw0',
		artist: '@froppii',
		event: 'Rewind'
	},
	{
		id: 49100124,
		slug: 'milkyway-logo',
		name: 'Milkyway Logo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-5467-771e-b29a-f1a115c7e826/A4X0WM7elJojDFwurKG0Rog4FnMS72ZN8iJB6eBnowU',
		artist: '@tongyu',
		event: 'Milkyway'
	},
	{
		id: 49100125,
		slug: 'orpheus-with-duck',
		name: 'Orpheus With Duck',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-a11d-7622-ac8c-f398cc124407/RL4mjBZWA9N7uIPW_aC8RyDqe1QCeUBA_vrAeJwJPcU',
		artist: '@nathanthealligator'
	},
	{
		id: 49100126,
		slug: 'juice-mahjong',
		name: 'Juice Mahjong',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-078a-719e-a14c-9ebe6f6389dd/i7JARqlBL7XcfitbZdEQy3aTNpUjJEoYIIBLybWElC4',
		artist: '@idksarah',
		event: 'Juice'
	},
	{
		id: 49100127,
		slug: 'polygon-popcorn',
		name: 'Polygon Popcorn',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-eed5-7e5e-ae2b-61231dfc7f79/WEFVRuW2DeyxL0GfLlKMVtpTRECLcWNsCyioHzpE_QY',
		artist: '@oodlia ju',
		event: 'Polygon'
	},
	{
		id: 49100128,
		slug: 'juice-lucky-cat',
		name: 'Juice Lucky Cat',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-f68d-7c85-8e8a-d68c7e860b8b/CP91kAh6gvnU50K5T2UmHFbirVH0VY7yEa74oVjrq2k',
		artist: '@kl',
		event: 'Juice'
	},
	{
		id: 49100129,
		slug: '3am-laptop',
		name: '3am Laptop',
		cdnUrl: 'https://cdn.hackclub.com/01a230e3-004d-7c87-acf6-ad4fc53413a8/3am_b.png',
		artist: '@Artby',
		event: '3am'
	},
	{
		id: 49100130,
		slug: 'siege-week-10',
		name: 'Siege Week 10',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-80e9-7020-a344-daec78b7cf6d/x7oKf92JQpSGOUQGXfuLZWsKUTXbWHL0EeR7yC0MKCc',
		artist: '@kl',
		event: 'Siege'
	},
	{
		id: 49100131,
		slug: 'blueprint-tent',
		name: 'Blueprint Tent',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-c3a1-719c-b324-2097929a3fa7/Cjhfo4RfP_VY2kR1i0HSQqcLRzkbrbIwV5mtD4UTHcU',
		artist: '@Ruby',
		event: 'Blueprint'
	},
	{
		id: 49100132,
		slug: 'hack-to-the-future',
		name: 'Hack To The Future',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-fc83-78ca-bf0f-3f6ef297eff2/AwXLKqq7GqOfe8I6bRB3rWxw06jh2sTxeMswddiztA8',
		artist: '@msw'
	},
	{
		id: 49100133,
		slug: '100-scenes',
		name: '100 Scenes',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-10cb-7c68-8ee0-52aadaf4cf37/10LgcZ2NKmzU1Zn571RLmI11dxgz-xgCJNwF5ourlqs',
		artist: '@Euan Ripper',
		event: 'SOM Grand Survey Expedition'
	},
	{
		id: 49100134,
		slug: 'stardance-jamming-star',
		name: 'Stardance Jamming Star',
		cdnUrl: 'https://cdn.hackclub.com/01a23314-5c97-710f-8c2d-cd00e9f8b8ae/sd_jammingstar.png',
		artist: '@GabL',
		event: 'Stardance'
	},
	{
		id: 49100135,
		slug: 'assemble',
		name: 'Assemble',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-7e97-7f2d-a9e0-d6917cd36883/LMnD9h7O3KYQvcLjKzOgh88Eul69l3ierdVd4KR35Ko',
		event: 'Assemble'
	},
	{
		id: 49100136,
		slug: '2025-summer-of-making',
		name: '2025 Summer of Making',
		cdnUrl:
			'https://cdn.hackclub.com/019e17af-4830-77e6-a92d-43f8a34d773f/MBlzXly1iLtRU3JzDJ7Y8vW-X9BEz5D8AiGKa4Fwmls%20-%20Edited.png',
		artist: '@msw',
		event: '2025 Summer of Making'
	},
	{
		id: 49100137,
		slug: 'graffiti-cd-player',
		name: 'Graffiti CD Player',
		cdnUrl: 'https://cdn.hackclub.com/019e9033-5781-79f6-bc39-235e620ee479/ks2.png',
		artist: '@ItsKareem'
	},
	{
		id: 49100138,
		slug: 'hack-in-the-club',
		name: 'Hack In The Club',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-ee2b-71a2-a2e2-e1aef20efde9/G28JsNg3Sm1tHvJ_5dZbr9YJUHC9yIFHBRDNoO8z25M',
		artist: '@msw'
	},
	{
		id: 49100139,
		slug: 'explorpheus-jones',
		name: 'Explorpheus Jones',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-a4ee-7a65-bae8-5e5018ac1e06/SHT1-QH9GDQriVhpypAgDxrfDQgA2AEF8cEuuRoLemU',
		artist: '@bunnyguy',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100140,
		slug: 'blot',
		name: 'Blot',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-9472-7b79-b32d-9224ff92687b/r2q_bSuFQPIVKl1jvBb1tkJDcdMZw0w2B1G03bgO9-0',
		event: 'Blot'
	},
	{
		id: 49100141,
		slug: 'burst',
		name: 'Burst',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-a433-774d-a2d5-311eff1db721/yop6vPfPC9G87YEQ3j6l0Xa_8CUNlRe9n7sdQXB8_PY'
	},
	{
		id: 49100142,
		slug: 'tricolor-heidi',
		name: 'Tricolor Heidi',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-14ab-7776-bca3-6bdf9aaaa1fe/DtMZSoYPbmtk-rdW6hZ31XpVyhDf22IeB4KZBQ2719w',
		artist: '@bunnyguy',
		event: 'Highway'
	},
	{
		id: 49100143,
		slug: 'sticky-holidays-day-10',
		name: 'Sticky Holidays - Day 10',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-054a-7fe6-9ba4-08cffad3981a/RAmy9XuX558ytoPlBRY5M-oM-jHg2vNLOzpkW8t7Zlo',
		artist: '@kestral',
		event: 'Sticky Holidays',
		shiny: true
	},
	{
		id: 49100144,
		slug: 'anxiety',
		name: 'Anxiety',
		cdnUrl:
			'https://cdn.hackclub.com/019d730a-6e02-765d-b785-9ddbb3318f5d/yWKazpUYeqhs4jeGnct0RUb8BWHE_Y3kUDYz-7jZ6ME',
		artist: '@Nicky Case'
	},
	{
		id: 49100145,
		slug: 'sticky-holidays-day-3',
		name: 'Sticky Holidays - Day 3',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-21bc-770f-9b65-9daeefede763/uTUqoE-w6y2aKPoNl9Z5GKkcs9IrEGS1w1WSaLxZiZc',
		artist: '@Ruby',
		event: 'Sticky Holidays'
	},
	{
		id: 49100146,
		slug: 'juice-kudos',
		name: 'Juice Kudos',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-3a2c-7e71-a19b-0aad12021961/Lus9ttq2KcAoc-nR0jFHZ3Hu7qzeJ8WB0Ee82Q6r2pg',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49100147,
		slug: 'cobalt-guild-patch',
		name: 'Cobalt Guild Patch',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-3a91-714d-8cf4-333d6ee25966/8ldmgZk17dDMwWoCmzaVM0JmiodsI6pB0_aBVdvOU5I',
		artist: '@bunnyguy',
		event: 'Undercity'
	},
	{
		id: 49100148,
		slug: 'phoebe',
		name: 'Phoebe',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-99be-7d6c-84ac-9bee04ee0ab0/7MvHNRmQl-Pk8R08j5lnNi-CMam4mIgWTk-8K8Q5FPg',
		artist: 'Rachel Albert'
	},
	{
		id: 49100149,
		slug: 'blueprint',
		name: 'Blueprint',
		cdnUrl:
			'https://cdn.hackclub.com/019d730e-45c4-7a4e-b322-fd533e142afd/N7XZUNn5GTL91yxAFd81ZwtXjhVzwduyMjPGp_Z2pJw',
		event: 'Blueprint'
	},
	{
		id: 49100150,
		slug: 'orphmoji-scared',
		name: 'Orphmoji Scared',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-a931-785f-a435-c0b3eba933ce/puQ5T1DQN2FkLKxkse1UyxSH_MfbowlTpN71hRGDrvo',
		artist: '@acon'
	},
	{
		id: 49100151,
		slug: 'logo',
		name: 'Logo',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-58c6-77b6-9893-31b70bf240a5/oS1z7dSNFz23u4Ca2Dl4se7ZXFlt8oxuiXwcd7Iuzl0'
	},
	{
		id: 49100152,
		slug: 'trashcan-heidi',
		name: 'Trashcan Heidi',
		cdnUrl: 'https://cdn.hackclub.com/019e14f9-1239-7a4f-8cfb-735cba1c559a/sticker%202.png',
		artist: '@froppii'
	},
	{
		id: 49100153,
		slug: 'cassette-tape',
		name: 'Cassette Tape',
		cdnUrl: 'https://cdn.hackclub.com/019e1f6f-b1b3-789c-95ad-f1ccc6de8932/image%20(31).png',
		artist: '@bunnyguy'
	},
	{
		id: 49100154,
		slug: 'juicer',
		name: 'Juicer',
		cdnUrl:
			'https://cdn.hackclub.com/019d730d-365e-7473-b394-9fe88e082344/KMduqqUKzbZ4QENzsrsO84P_PxRVzA-6BPG8f-gAH1s',
		artist: '@magic frog',
		event: 'Juice'
	},
	{
		id: 49100155,
		slug: 'juice-shanghai',
		name: 'Juice Shanghai',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-e7c6-72cd-b6eb-bddb35e99f7a/D9mE5Vmu8-qpCo7J_cA6NYT-gwDJqamEAEXXwvjYrnE',
		artist: '@Lav',
		event: 'Juice'
	},
	{
		id: 49100156,
		slug: 'boldly-go',
		name: 'Boldly Go',
		cdnUrl:
			'https://cdn.hackclub.com/019d730c-b78d-70b5-b60c-74fb8ea4e596/8j4O2TMdtpg0FDhdvGVDNMnU7makO0m4-oFbWhwhrIE',
		artist: '@ToxicStarfall',
		event: 'Summer of Making Stickerlode'
	},
	{
		id: 49100157,
		slug: 'jurassic-hack',
		name: 'Jurassic Hack',
		cdnUrl:
			'https://cdn.hackclub.com/019d730b-4c5c-7c01-a607-efb02c5d7be8/QGazAI-VmM74wZdr2ujz_YWF7VI0ALEWeaRphIhR9Ao'
	}
];

export function slugifySticker(value: string): string {
	return value
		.trim()
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');
}

export function findHackClubSticker(query: string | number): HackClubSticker | undefined {
	if (typeof query === 'number') return HACKCLUB_STICKERS.find((s) => s.id === query);
	const trimmed = query.trim();
	if (!trimmed) return undefined;
	if (/^d+$/.test(trimmed)) {
		const byId = HACKCLUB_STICKERS.find((s) => s.id === Number(trimmed));
		if (byId) return byId;
	}
	const lower = trimmed.toLowerCase();
	const slug = slugifySticker(trimmed);
	return HACKCLUB_STICKERS.find((s) => s.slug === slug || s.name.trim().toLowerCase() === lower);
}
