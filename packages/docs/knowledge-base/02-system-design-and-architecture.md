# System Design & Architecture

> Source: YouTrack knowledge base, article BOO-A-2.

This document focuses exclusively on the system design and technical conception of the Booking & Reservation System. It details the target architecture, core components, use case modeling, and the conceptual domain model that underpins the platform.

![Domain sketch: business, employees, resources, slots and clients](assets/domain-sketch.png)

The goal is to provide a clear and structured technical vision suitable for architects, developers, and reviewers, and to serve as a foundation for implementation and further technical specifications.

## 1. Use Case

The use case model describes the functional interactions between external actors and the Booking & Reservation System. It provides a user-centric view of system behavior and establishes a clear link between business workflows and technical components.

<details> <summary><b>UC-01: Consult Availability</b></summary>

* Primary Actor: Business Client
* Secondary Actors: Availability & Scheduling Service
* Description: The Business Client consults the availability of resources by selecting a business, a date, and a desired time range. The system validates availability rules, capacity constraints, and existing bookings before returning a list of eligible resources.
* Note: This is the entry point of the booking journey; optimized for performance and accuracy.

</details>

<details> <summary><b>UC-02: Create Reservation</b></summary>

* Primary Actor: Business Client
* Secondary Actors: Booking Engine, Availability & Scheduling Service
* Description: The Business Client selects a specific resource and initiates a reservation request. The system performs a final availability check and creates a temporary reservation associated with an expiration window.
* Locking Logic: During this period, the selected slot is logically locked to prevent conflicting reservations.

</details>

<details> <summary><b>UC-03: Confirm Booking</b></summary>

* Primary Actor: Business Client
* Secondary Actors: Payment Service, Notification Service
* Description: The Business Client confirms the reservation by completing the payment process. Upon successful payment validation, the system converts the reservation into a confirmed booking.
* Error Handling: In case of failure or timeout, the reservation is automatically released. Confirmation notifications are sent upon success.

</details>

<details> <summary><b>UC-04: Manage Resources and Availability</b></summary>

* Primary Actor: Business Owner
* Description: The Business Owner manages the operational configuration of their business by creating and maintaining resources, defining availability schedules, capacity limits, pricing rules, and cancellation policies.
* Goal: Ensures that business-specific configurations directly drive booking behavior.

</details>

<details> <summary><b>UC-05: Monitor and Manage Bookings</b></summary>

* Primary Actor: Business Owner
* Description: The Business Owner consults and manages bookings related to their business. This includes validating bookings, handling cancellations, resolving conflicts, and accessing booking history and performance indicators.

</details>

<details> <summary><b>UC-06: Manage Platform Configuration</b></summary>

* Primary Actor: Administrator (Platform Owner)
* Description: The Administrator manages platform-wide configuration, including tenant onboarding, subscription plans, global policies, role definitions, and system monitoring.
* Goal: Ensures governance, security, and operational oversight across all tenants.

</details>

## 2. Class Diagram

The conceptual class diagram defines the core domain entities of the Booking & Reservation System and their relationships. It reflects the business structure of the platform and serves as a foundation for detailed design, database modeling, and API definition. The model follows domain-driven design principles and clearly separates tenant-level data from platform-level concerns.
![Conceptual class diagram](assets/class-diagram.png)
