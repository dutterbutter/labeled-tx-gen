// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

contract MixerMock {
    event Deposit(address indexed from, uint256 amount, bytes32 note);
    event Withdraw(address indexed to, uint256 amount, bytes32 note);

    function deposit(bytes32 note) external payable {
        require(msg.value > 0, "ZERO");
        emit Deposit(msg.sender, msg.value, note);
    }

    function withdraw(address payable to, uint256 amount, bytes32 note) external {
        (bool ok, ) = to.call{value: amount}("");
        require(ok, "FAIL");
        emit Withdraw(to, amount, note);
    }
}
