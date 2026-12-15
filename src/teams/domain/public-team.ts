export interface PublicTeamPlayer {
	id: string;
	name: string;
	nickname: string;
	dorsal?: number;
	position?: string;
}

export interface PublicTeam {
	id: string;
	name: string;
	tournaments: string[];
	playerCount: number;
	player: PublicTeamPlayer[];
	logo?: string;
	placeId?: string;
	crestUrl?: string;
	kitColor?: string;
	kitPattern?: "solid" | "horizontal-stripes" | "vertical-stripes" | "quartered" | "sash";
	kitColors?: string[];
	publicRegistration: boolean;
}
