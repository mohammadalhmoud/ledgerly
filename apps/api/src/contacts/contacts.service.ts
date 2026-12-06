import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ContactType, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CreateContactDto, UpdateContactDto } from './dto/contact.dto';
import { ListContactsQuery } from './dto/list-contacts.query';

@Injectable()
export class ContactsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string, query: ListContactsQuery) {
    const typeFilter =
      query.type === ContactType.CUSTOMER
        ? { in: [ContactType.CUSTOMER, ContactType.BOTH] }
        : query.type === ContactType.VENDOR
          ? { in: [ContactType.VENDOR, ContactType.BOTH] }
          : query.type
            ? { equals: query.type }
            : undefined;

    return this.prisma.contact.findMany({
      where: {
        organizationId,
        ...(typeFilter && { type: typeFilter }),
        ...(query.search && {
          OR: [
            { name: { contains: query.search, mode: 'insensitive' } },
            { company: { contains: query.search, mode: 'insensitive' } },
            { email: { contains: query.search, mode: 'insensitive' } },
          ],
        }),
      },
      include: { _count: { select: { invoices: true, bills: true } } },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
  }

  async get(organizationId: string, contactId: string) {
    const contact = await this.prisma.contact.findFirst({
      where: { id: contactId, organizationId },
      include: {
        _count: { select: { invoices: true, bills: true } },
        invoices: {
          select: { id: true, number: true, issueDate: true, total: true, status: true },
          orderBy: { issueDate: 'desc' },
          take: 5,
        },
      },
    });
    if (!contact) throw new NotFoundException('Contact not found');
    return contact;
  }

  async create(organizationId: string, dto: CreateContactDto, actorId?: string) {
    return this.prisma.$transaction(async (tx) => {
      const contact = await tx.contact.create({
        data: {
          organizationId,
          name: dto.name.trim(),
          type: dto.type ?? ContactType.CUSTOMER,
          email: dto.email?.trim().toLowerCase(),
          phone: dto.phone?.trim(),
          company: dto.company?.trim(),
          address: dto.address?.trim(),
          notes: dto.notes?.trim(),
          isActive: dto.isActive ?? true,
        },
      });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'contact.created',
          entityType: 'CONTACT',
          entityId: contact.id,
          summary: `Added ${contact.type === 'VENDOR' ? 'vendor' : 'customer'} ${contact.name}`,
          metadata: { name: contact.name, type: contact.type },
        },
        tx,
      );
      return contact;
    });
  }

  async update(organizationId: string, contactId: string, dto: UpdateContactDto, actorId?: string) {
    const existing = await this.get(organizationId, contactId);

    const data: Prisma.ContactUpdateInput = {
      name: dto.name?.trim(),
      type: dto.type,
      isActive: dto.isActive,
    };
    const nullableFields = ['email', 'phone', 'company', 'address', 'notes'] as const;
    for (const field of nullableFields) {
      if (dto[field] !== undefined) {
        data[field] = dto[field]?.trim() || null;
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const contact = await tx.contact.update({ where: { id: contactId }, data });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'contact.updated',
          entityType: 'CONTACT',
          entityId: contactId,
          summary: `Updated contact ${contact.name}`,
          metadata: {
            before: { name: existing.name, type: existing.type },
            after: { name: contact.name, type: contact.type },
          },
        },
        tx,
      );
      return contact;
    });
  }

  async remove(organizationId: string, contactId: string, actorId?: string) {
    const contact = await this.get(organizationId, contactId);
    const [invoices, bills] = await Promise.all([
      this.prisma.invoice.count({ where: { contactId } }),
      this.prisma.bill.count({ where: { contactId } }),
    ]);
    if (invoices + bills > 0) {
      throw new BadRequestException(
        'This contact has documents. Deactivate them instead of deleting.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.contact.delete({ where: { id: contactId } });
      await this.audit.record(
        {
          organizationId,
          actorId,
          action: 'contact.deleted',
          entityType: 'CONTACT',
          entityId: contactId,
          summary: `Deleted contact ${contact.name}`,
          metadata: { name: contact.name, type: contact.type },
        },
        tx,
      );
      return { removed: true };
    });
  }
}
