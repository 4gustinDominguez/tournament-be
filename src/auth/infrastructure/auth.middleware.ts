import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";

import { getJwtSecret } from "../../shared/config";
import { UserRole } from "../domain/user";

const jwtSecret = getJwtSecret();

interface JwtPayload {
	id: string;
	email: string;
	role: UserRole;
}

interface AuthRequest extends Request {
	user?: JwtPayload;
}

export const isAuthenticated = (
	req: Request,
	res: Response,
	next: NextFunction,
): void | Response => {
	const authHeader = req.headers.authorization;
	if (!authHeader || !authHeader.startsWith("Bearer ")) {
		return res.status(401).json({ message: "No token provided" });
	}

	const token = authHeader.split(" ")[1];

	try {
		const decoded = jwt.verify(token, jwtSecret) as JwtPayload;
		(req as AuthRequest).user = decoded;
		next();
	} catch (_error) {
		return res.status(401).json({ message: "Invalid or expired token" });
	}
};

export const optionalAuthentication = (
	req: Request,
	res: Response,
	next: NextFunction,
): void | Response => {
	const authHeader = req.headers.authorization;
	if (!authHeader) {
		next();

		return;
	}

	if (!authHeader.startsWith("Bearer ")) {
		return res.status(401).json({ message: "Invalid authorization header" });
	}

	try {
		const decoded = jwt.verify(authHeader.split(" ")[1], jwtSecret) as JwtPayload;
		(req as AuthRequest).user = decoded;
		next();
	} catch (_error) {
		return res.status(401).json({ message: "Invalid or expired token" });
	}
};

export const hasRole = (
	roles: UserRole[],
): ((req: Request, res: Response, next: NextFunction) => void | Response) => {
	return (req: Request, res: Response, next: NextFunction) => {
		const user = (req as AuthRequest).user;
		if (!user || !roles.includes(user.role)) {
			return res.status(403).json({ message: "Unauthorized role" });
		}
		next();
	};
};
