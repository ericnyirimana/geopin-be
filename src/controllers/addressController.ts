import { Request, Response, NextFunction } from 'express';
import { createAddressSchema, updateAddressSchema, addressQuerySchema } from '../validators';
import * as addressService from '../services/addressService';
import { streamCsv } from '../utils/csv';

const ip = (req: Request) => req.ip ?? 'unknown';

export const getAddresses = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = addressQuerySchema.parse(req.query);
    const result = await addressService.getAddresses(req.user!.userId, req.user!.role, req.user!.orgId, query);
    res.json(result);
  } catch (err) { next(err); }
};

export const exportCsv = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const query = addressQuerySchema.parse(req.query);
    const result = await addressService.getAddresses(req.user!.userId, req.user!.role, req.user!.orgId, { ...query, limit: '10000' });
    streamCsv(res, 'addresses.csv',
      ['id', 'code', 'name', 'category', 'description', 'lat', 'lng', 'region', 'reverseGeocodedAddress', 'isPublic', 'userId', 'userName', 'createdAt'],
      result.data
    );
  } catch (err) { next(err); }
};

export const getByCode = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const address = await addressService.getAddressByCode(req.params.code);
    res.json(address);
  } catch (err) { next(err); }
};

export const getById = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const address = await addressService.getAddressById(req.params.id, req.user!.userId, req.user!.role, req.user!.orgId);
    res.json(address);
  } catch (err) { next(err); }
};

export const createAddress = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = createAddressSchema.parse(req.body);
    const address = await addressService.createAddress(data, req.user!.userId, req.user!.role, req.user!.orgId, ip(req));
    res.status(201).json(address);
  } catch (err) { next(err); }
};

export const updateAddress = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = updateAddressSchema.parse(req.body);
    const address = await addressService.updateAddress(req.params.id, data, req.user!.userId, req.user!.role, req.user!.orgId, ip(req));
    res.json(address);
  } catch (err) { next(err); }
};

export const deleteAddress = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await addressService.deleteAddress(req.params.id, req.user!.userId, req.user!.role, req.user!.orgId, ip(req));
    res.status(204).send();
  } catch (err) { next(err); }
};

export const shareAddress = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await addressService.shareAddress(req.params.id, req.user!.userId);
    res.json(result);
  } catch (err) { next(err); }
};
