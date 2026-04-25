// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract PaySlipEscrow {
    enum JobStatus {
        Created,
        Funded,
        Released,
        Disputed
    }

    struct Job {
        address client;
        address freelancer;
        uint256 amount;
        JobStatus status;
    }

    uint256 public nextJobId;
    mapping(uint256 => Job) public jobs;

    event JobCreated(uint256 indexed jobId, address indexed client, address indexed freelancer, uint256 amount);
    event JobFunded(uint256 indexed jobId);
    event JobReleased(uint256 indexed jobId);
    event JobDisputed(uint256 indexed jobId);

    function createJob(address freelancer) external payable returns (uint256 jobId) {
        require(msg.value > 0, "Amount required");
        jobId = nextJobId++;
        jobs[jobId] = Job({
            client: msg.sender,
            freelancer: freelancer,
            amount: msg.value,
            status: JobStatus.Funded
        });
        emit JobCreated(jobId, msg.sender, freelancer, msg.value);
        emit JobFunded(jobId);
    }

    function release(uint256 jobId) external {
        Job storage job = jobs[jobId];
        require(msg.sender == job.client, "Only client");
        require(job.status == JobStatus.Funded, "Not funded");
        job.status = JobStatus.Released;
        (bool ok,) = payable(job.freelancer).call{value: job.amount}("");
        require(ok, "Transfer failed");
        emit JobReleased(jobId);
    }

    function raiseDispute(uint256 jobId) external {
        Job storage job = jobs[jobId];
        require(msg.sender == job.client || msg.sender == job.freelancer, "Forbidden");
        require(job.status == JobStatus.Funded, "Not funded");
        job.status = JobStatus.Disputed;
        emit JobDisputed(jobId);
    }
}
