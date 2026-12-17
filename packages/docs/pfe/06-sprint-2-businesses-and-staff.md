# Chapter 5 — Sprint 2: Businesses, staff and tenancy

## Introduction

With authentication in place, the second sprint introduces the tenants of the platform: businesses. A user can create a business and becomes its owner; the owner invites employees and gives each a business role. This sprint also establishes the isolation of each business's data, on which every later module relies.

**Sprint goal:** *businesses with their team, strictly isolated from each other.*

**Duration:** 2 weeks.

## 5.1 Sprint backlog

| Story | Task | Estimate (h) |
|---|---|:---:|
| US-07 Create a business | `businesses` and `business_members` tables, migration | 3 |
| | Creation endpoint: the creator becomes `owner` in the same transaction | 3 |
| | Unique slug generated from the name, for public pages | 2 |
| US-08 Business profile | Profile and settings endpoints (timezone, contact, booking rules) | 4 |
| | Logo upload | 4 |
| US-09 Team | `invitations` table, invitation by email with a one-time token | 6 |
| | Accept an invitation; enforce "one business per user" | 4 |
| | Change a member's role, deactivate a member; keep at least one owner | 4 |
| US-10 Isolation | `@BusinessRoles()` decorator and `BusinessRolesGuard` | 5 |
| | Membership and business role in the access token | 2 |
| | Repository convention: every tenant query takes the `businessId` | 2 |
| All | End-to-end tests, including cross-tenant access attempts | 6 |

## 5.2 Analysis

### 5.2.1 Use case diagram of the sprint

```mermaid
flowchart LR
    user([Signed-in user])
    owner([Business owner])
    invitee([Invited user])
    mail([Email service])

    subgraph Organizations
        c((Create a business))
        p((Manage the profile and settings))
        i((Invite an employee))
        a((Accept an invitation))
        r((Change a member's role))
        d((Deactivate a member))
    end

    user --> c
    owner --> p
    owner --> i
    owner --> r
    owner --> d
    invitee --> a
    i --- mail
```

*Figure 5.1 — Use case diagram of Sprint 2.*

### 5.2.2 Textual description: "Invite an employee"

| | |
|---|---|
| **Actor** | Business owner |
| **Precondition** | The owner is signed in; their business is active. |
| **Postcondition** | The invited person is a member of the business with the chosen role. |
| **Nominal scenario** | 1. The owner enters the employee's email and chooses a role (`manager` or `staff`). 2. The system creates an invitation with a one-time token valid for 7 days and emails the link. 3. The invited person opens the link, signs in or signs up. 4. The system checks that they belong to no other business, creates the membership and marks the invitation as accepted. |
| **Alternatives** | 4a. The person already belongs to a business: `ALREADY_MEMBER`. 3a. Expired or used invitation: `INVALID_TOKEN`. |

### 5.2.3 Business rules

| ID | Rule |
|---|---|
| BR-ORG-01 | A user belongs to at most one business at a time (unique `user_id` in `business_members`). |
| BR-ORG-02 | A business always has at least one active `owner`. |
| BR-ORG-03 | Only an `owner` invites members, changes roles and edits the business settings. |
| BR-ORG-04 | A deactivated member keeps their history but loses access to the business at their next session renewal. |
| BR-ORG-05 | Every query on business data is filtered by the business of the route, checked against the user's membership. |

## 5.3 Design

### 5.3.1 Access control for business routes

```mermaid
sequenceDiagram
    actor M as Manager of business A
    participant G as BusinessRolesGuard
    participant C as ServicesController

    M->>G: PATCH /businesses/B/services/42
    Note over G: request.user.membership = { businessId: A, role: manager }<br/>route requires @BusinessRoles('owner', 'manager')
    G->>G: businessId of the route (B) ≠ membership (A)
    G-->>M: 403 FORBIDDEN
    M->>G: PATCH /businesses/A/services/42
    G->>G: same business, role allowed
    G->>C: update(businessId = A, id = 42, body)
    C-->>M: 200 { success: true, data }
```

*Figure 5.2 — Isolation of business routes.*

### 5.3.2 Class diagram of the sprint

```mermaid
classDiagram
    class User
    class Business {
        +uuid id
        +string name
        +string slug
        +string timezone
        +SubscriptionTier tier
        +bool isActive
    }
    class BusinessMember {
        +BusinessRole role
        +bool isActive
    }
    class Invitation {
        +uuid id
        +string email
        +BusinessRole role
        +string tokenHash
        +datetime expiresAt
        +datetime acceptedAt
    }
    User "1" -- "0..1" BusinessMember
    Business "1" -- "1..*" BusinessMember
    Business "1" -- "0..*" Invitation
```

*Figure 5.3 — Class diagram of Sprint 2.*

## 5.4 Implementation

Routes of a business are declared with the roles they require; the guard does the rest:

```ts
@Controller('businesses/:businessId/members')
export class MembersController {
  @BusinessRoles('owner')
  @Post('invitations')
  invite(@Param('businessId') businessId: string, @Body() body: InviteMemberDto) {
    return this.members.invite(businessId, body)
  }
}
```

> *[Figure 5.4 — Screenshot of the business creation form.]*
>
> *[Figure 5.5 — Screenshot of the team management page.]*

## 5.5 Tests

| # | Test | Expected result |
|---|---|---|
| T2-01 | A user creates a business | The business exists; the user is its `owner` |
| T2-02 | A member of a business tries to create another | `409 ALREADY_MEMBER` |
| T2-03 | The owner invites an employee who accepts | Membership created with the chosen role |
| T2-04 | An invitation is used twice | `400 INVALID_TOKEN` the second time |
| T2-05 | The last owner tries to leave or be demoted | `409 CONFLICT` |
| T2-06 | A `staff` member edits the business settings | `403 FORBIDDEN` |
| T2-07 | A manager of business A reads business B's data | `403 FORBIDDEN` |

## 5.6 Sprint review and retrospective

> *[To complete at the end of the sprint.]*

## Conclusion

This sprint introduced businesses and their teams, and established the isolation of their data through business roles checked on every route. The platform can now host several businesses side by side; the next sprint lets them describe their services, resources and availability.

---

[← Previous: Chapter 4 — Sprint 1](05-sprint-1-authentication.md) · [Contents](README.md) · [Next: Chapter 6 — Sprint 3 →](07-sprint-3-catalog-and-availability.md)
