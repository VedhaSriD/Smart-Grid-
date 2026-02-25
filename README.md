# Smart-Grid-
Smart Grid Energy Distribution Manager is a multithreaded simulation that uses OS concepts like priority scheduling and synchronization to distribute energy efficiently, ensuring critical sectors like hospitals receive faster and reliable power during limited supply.
 Smart Grid Energy Distribution Manager

Overview

The Smart Grid Energy Distribution Manager is a multithreaded simulation that demonstrates how Operating System concepts can be applied to real-world smart grid energy management.
It models how electricity from multiple sources (Solar, Wind, and Main Grid) is distributed to different consumers while ensuring that critical infrastructure receives priority during limited supply.

 Problem Statement:

Renewable energy sources are unpredictable, which can lead to power shortages.
Traditional distribution methods treat all consumers equally, causing delays for essential services.

Goal:
Design a synchronized, priority-based system that ensures faster and reliable power delivery to critical sectors such as hospitals while maintaining overall efficiency.


OS Concepts Implemented

| OS Concept              | Application in Smart Grid               |
| ----------------------- | --------------------------------------- |
| Priority Scheduling     | Critical loads receive power first      |
| Readers–Writers Problem | Safe concurrent monitoring of grid data |
| Producer–Consumer Model | Energy generation and consumption flow  |
| Bounded Buffer          | Limited storage/transmission capacity   |
| Semaphores / Mutex      | Prevent race conditions in allocation   |
| Deadlock Avoidance      | Conflict-free energy distribution       |

System Components

Energy Sources
Solar Energy (fluctuating input)
Wind Energy (variable input)
Main Grid (stable backup)

Core Modules

1)SourceMonitor Thread-Updates available renewable energy dynamically.
2)GridStatus- Stores real-time energy availability,  Protected using synchronization locks.
3)EnergyBuffer-Represents limited energy storage.
4)LoadBalancer Thread-Allocates power using priority-based scheduling.

 Consumers (Priority-Based)

1. Hospital– Critical Priority
2. Factory– High Priority
3. Homes– Normal Priority
4. EV Charging Stations– Deferrable Load


Working Principle

1. Energy sources generate power dynamically.
2. SourceMonitor updates shared grid data.
3. LoadBalancer reads available energy safely using synchronization.
4. Energy is placed into a bounded buffer.
5. Consumers pull energy based on priority scheduling.
6. System continuously adapts to demand and supply fluctuations.


Key Features

✔ Multithreaded real-time simulation
✔ Priority-based electricity allocation
✔ Synchronization using locks/semaphores
✔ Efficient energy utilization under constraints
✔ Demonstrates real-world application of OS theory


 Results

The simulation shows that priority scheduling:
Significantly reduces power delivery delay to critical infrastructure.
Improves system stability during shortages.
Minimizes energy wastage through synchronized allocation.
Ensures fairness while protecting high-priority loads.


 Technologies Used

Java (Multithreading & Concurrency)
Synchronization Primitives (Locks / Semaphores)
Queue Data Structure (Bounded Buffer)
Basic Visualization for monitoring distribution

Learning Outcomes

This project connects academic Operating System concepts with practical applications in:

Smart Cities
Sustainable Energy Systems
Resource Scheduling
Critical Infrastructure Protection

Future Scope
Integration with IoT-enabled smart meters
AI-based demand forecasting
Distributed smart grid simulation
Cloud-based monitoring and analytics


 Conclusion

This project demonstrates how classical synchronization and scheduling techniques from Operating Systems can be used to design intelligent, efficient, and priority-aware smart grid energy distribution systems.
